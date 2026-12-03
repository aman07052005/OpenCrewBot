import { connection } from "next/server";
import type { CreateExecutionRunInput } from "@/lib/server/execution-engine";
import { body, handle } from "@/lib/server/http";
import { createRun, runs } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function GET(request: Request) {
  await connection();
  return handle(async () => {
    const demoOwner = publicDemoOwner(request);
    if (process.env.OPENCREWBOT_PUBLIC_DEMO === "1" && !demoOwner) return Response.json({ error: "Public demo visitor session is required." }, { status: 403 });
    const raw = new URL(request.url).searchParams.get("limit");
    const limit = raw === null ? 100 : Number(raw);
    const rawOffset = new URL(request.url).searchParams.get("offset");
    const offset = rawOffset === null ? 0 : Number(rawOffset);
    const beforeCreatedAt = new URL(request.url).searchParams.get("beforeCreatedAt");
    const beforeId = new URL(request.url).searchParams.get("beforeId");
    const before = beforeCreatedAt && beforeId ? { createdAt: beforeCreatedAt, id: beforeId } : undefined;
    return { runs: await runs(limit, offset, before, demoOwner) };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const demoOwner = publicDemoOwner(request);
    if (process.env.OPENCREWBOT_PUBLIC_DEMO === "1" && !demoOwner) return Response.json({ error: "Public demo visitor session is required." }, { status: 403 });
    if (process.env.OPENCREWBOT_PUBLIC_DEMO === "1") {
      const raw = await request.text();
      if (raw.length > 128_000) return Response.json({ error: "Public demo run payload is limited to 128 KB." }, { status: 413 });
      let input: CreateExecutionRunInput;
      try { input = JSON.parse(raw) as CreateExecutionRunInput; } catch { return Response.json({ error: "Expected a JSON body." }, { status: 400 }); }
      return { run: await createRun(input, demoOwner) };
    }
    return { run: await createRun(await body<CreateExecutionRunInput>(request)) };
  });
}

import { connection } from "next/server";
import { handle } from "@/lib/server/http";
import { listProviders } from "@/lib/server/model-routing";
import { body } from "@/lib/server/http";
import { saveVisitorProvider } from "@/lib/server/provider-credentials";
export async function GET() { await connection(); return handle(async () => ({ providers: await listProviders() })); }
export async function POST(request: Request) {
  return handle(async () => {
    const result = await saveVisitorProvider(await body<unknown>(request));
    return { saved: result, providers: await listProviders() };
  });
}

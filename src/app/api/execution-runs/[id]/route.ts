import { connection } from "next/server";
import { handle } from "@/lib/server/http";
import { inspectRun } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function GET(_request: Request, ctx: RouteContext<"/api/execution-runs/[id]">) {
  await connection();
  return handle(async () => ({ run: await inspectRun((await ctx.params).id, publicDemoOwner(_request)) }));
}

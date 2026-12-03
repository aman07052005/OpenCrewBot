import { handle } from "@/lib/server/http";
import { startRun } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function POST(request: Request, ctx: RouteContext<"/api/execution-runs/[id]/start">) {
  return handle(async () => ({ run: await startRun((await ctx.params).id, publicDemoOwner(request)) }));
}

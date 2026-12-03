import { handle } from "@/lib/server/http";
import { cancelRun } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function POST(request: Request, ctx: RouteContext<"/api/execution-runs/[id]/cancel">) {
  return handle(async () => ({ run: await cancelRun((await ctx.params).id, publicDemoOwner(request)) }));
}

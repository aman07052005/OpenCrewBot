import { handle } from "@/lib/server/http";
import { rejectTask } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function POST(request: Request, ctx: RouteContext<"/api/execution-runs/[id]/tasks/[taskId]/reject">) {
  return handle(async () => {
    const { id, taskId } = await ctx.params;
    return { task: await rejectTask(id, taskId, publicDemoOwner(request)) };
  });
}

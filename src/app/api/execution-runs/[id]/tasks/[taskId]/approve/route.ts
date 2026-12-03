import { handle } from "@/lib/server/http";
import { approveTask } from "@/lib/server/execution-service";
import { publicDemoOwner } from "@/lib/server/public-demo";

export async function POST(request: Request, ctx: RouteContext<"/api/execution-runs/[id]/tasks/[taskId]/approve">) {
  return handle(async () => {
    const { id, taskId } = await ctx.params;
    return { task: await approveTask(id, taskId, publicDemoOwner(request)) };
  });
}

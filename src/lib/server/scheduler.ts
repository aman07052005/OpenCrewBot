import { tickScheduledWorkflows } from "./scheduled-workflows";
import { tickAutomaticCollaborations } from "./collaboration-service";
import { tickExpiredExecutionActions } from "./execution-service";
import { knownVisitorWorkspaces, withWorkspace, type WorkspaceContext } from "./workspace-context";
import { boot } from "./service";
import { loadVisitorCredentials } from "./provider-credentials";

const INTERVAL_MS = 30_000;
const g = globalThis as unknown as { __opencrewbotScheduler?: ReturnType<typeof setInterval>; __opencrewbotSchedulerTick?: Promise<void> };

function allowed(): boolean {
  return process.env.NODE_ENV !== "test"
    && process.env.NEXT_PHASE !== "phase-production-build"
    && process.env.OPENCREWBOT_DISABLE_SCHEDULER !== "1";
}

/** Starts one process-local ticker. Durable occurrence claims prevent duplicates across processes. */
export function startScheduler(): void {
  if (!allowed() || g.__opencrewbotScheduler) return;
  const tick = () => {
    if (g.__opencrewbotSchedulerTick) return;
    const contexts: Array<WorkspaceContext | undefined> = [undefined, ...knownVisitorWorkspaces()];
    g.__opencrewbotSchedulerTick = Promise.allSettled(contexts.map((context) => {
      const run = async () => {
        await loadVisitorCredentials();
        await boot();
        const results = await Promise.allSettled([tickScheduledWorkflows(), tickAutomaticCollaborations(), tickExpiredExecutionActions()]);
        for (const result of results) if (result.status === "rejected") console.error("[opencrewbot scheduler]", result.reason);
      };
      return context ? withWorkspace(context, run) : run();
    })).then(() => undefined).finally(() => { g.__opencrewbotSchedulerTick = undefined; });
  };
  tick();
  g.__opencrewbotScheduler = setInterval(tick, INTERVAL_MS);
}

export function stopSchedulerForTests(): void {
  if (g.__opencrewbotScheduler) clearInterval(g.__opencrewbotScheduler);
  g.__opencrewbotScheduler = undefined;
}

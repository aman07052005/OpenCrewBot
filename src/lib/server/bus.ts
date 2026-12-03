// In-process fan-out of server events to every open SSE connection.
import type { ServerEvent } from "@/lib/shared/types";
import { workspaceId } from "./workspace-context.ts";

type Listener = (event: ServerEvent) => void;

type Subscription = { workspace: string; listener: Listener };
const g = globalThis as unknown as { __opencrewbotBus?: Set<Subscription> };
const listeners = (g.__opencrewbotBus ??= new Set());

export function publish(event: ServerEvent): void {
  const workspace = workspaceId();
  for (const { workspace: subscriberWorkspace, listener } of listeners) {
    if (workspace !== subscriberWorkspace) continue;
    try {
      listener(event);
    } catch {
      // A broken connection must not stop delivery to the others.
    }
  }
}

export function subscribe(listener: Listener): () => void {
  const subscription = { workspace: workspaceId(), listener };
  listeners.add(subscription);
  return () => listeners.delete(subscription);
}

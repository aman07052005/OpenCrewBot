import { subscribe } from "@/lib/server/bus";
import { boot } from "@/lib/server/service";
import { withVisitorWorkspace } from "@/lib/server/workspace-context";
import { loadVisitorCredentials } from "@/lib/server/provider-credentials";

// One SSE stream carries every live update: message snapshots, text deltas,
// who's running, and roster changes. The browser folds it into its state.
export async function GET(request: Request) {
  return withVisitorWorkspace(request.headers.get("x-opencrewbot-demo-visitor") ?? undefined, async () => {
  await loadVisitorCredentials();
  await boot();
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      send(": connected\n\n");
      const unsubscribe = subscribe((event) => send(`data: ${JSON.stringify(event)}\n\n`));
      const heartbeat = setInterval(() => send(": ping\n\n"), 15_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      request.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
  });
}

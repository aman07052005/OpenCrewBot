import { InputError, boot } from "./service";
import { headers } from "next/headers";
import { withVisitorWorkspace } from "./workspace-context";
import { loadVisitorCredentials } from "./provider-credentials";

/** Run a route body after boot; input mistakes become 400s with a readable message. */
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const requestHeaders = await headers();
    return await withVisitorWorkspace(requestHeaders.get("x-opencrewbot-demo-visitor") ?? undefined, async () => {
      await loadVisitorCredentials();
      await boot();
      const result = await fn();
      if (result instanceof Response) return result;
      return Response.json(result ?? { ok: true });
    });
  } catch (error) {
    if (error instanceof InputError) return Response.json({ error: error.message }, { status: 400 });
    console.error("[opencrewbot]", error);
    const message = error instanceof Error ? error.message : "Something went wrong.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function body<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new InputError("Expected a JSON body.");
  }
}

export const conversationParam = (raw: string) => decodeURIComponent(raw);

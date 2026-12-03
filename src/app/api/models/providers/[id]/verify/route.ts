import { body, handle } from "@/lib/server/http";
import { verifyProviderConnection } from "@/lib/server/provider-runtime";
import { InputError } from "@/lib/server/errors";

export async function POST(_request: Request, ctx: RouteContext<"/api/models/providers/[id]/verify">) {
  return handle(async () => {
    await body<Record<string, never>>(_request);
    const { id } = await ctx.params;
    if (id !== "openai-compatible" && id !== "ollama" && id !== "nebius") throw new InputError("This provider cannot be verified here.");
    if (id === "nebius" && process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") throw new InputError("Use the deployment's provider configuration for Nebius.");
    return { verification: await verifyProviderConnection(id) };
  });
}

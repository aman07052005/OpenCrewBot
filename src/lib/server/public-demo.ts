import { InputError } from "./errors";
import { workspaceId } from "./workspace-context";

/** The proxy overwrites this header after validating/creating the visitor cookie. */
export function publicDemoOwner(request: Request): string | undefined {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") return undefined;
  const owner = request.headers.get("x-opencrewbot-demo-visitor");
  return owner && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(owner) && workspaceId() !== "owner" ? workspaceId() : undefined;
}

export function requirePublicDemoOwner(owner?: string): string | undefined {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO === "1" && !owner) throw new InputError("A public demo visitor session is required.");
  return owner;
}

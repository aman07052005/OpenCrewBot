export type PublicDemoDestination =
  | { view: "executions"; runId: string | null; hash: string }
  | { view: "skills"; hash: "#skills" }
  | { view: "directory"; kind: "bot" | "room"; id: string; hash: string };

const RUN_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Allow only views backed by the public demo's sanitized bootstrap data. */
export function resolvePublicDemoDestination(rawHash: string, botIds: ReadonlySet<string>, roomIds: ReadonlySet<string>): PublicDemoDestination {
  let hash: string;
  try { hash = decodeURIComponent(rawHash.replace(/^#/, "")); }
  catch { return { view: "executions", runId: null, hash: "#executions" }; }
  if (hash === "skills") return { view: "skills", hash: "#skills" };
  if (hash === "executions") return { view: "executions", runId: null, hash: "#executions" };
  if (hash.startsWith("executions:")) {
    const runId = hash.slice("executions:".length);
    if (RUN_ID.test(runId)) return { view: "executions", runId, hash: `#executions:${encodeURIComponent(runId)}` };
    return { view: "executions", runId: null, hash: "#executions" };
  }
  const match = /^(agents|rooms)\/([a-z0-9_-]+)$/i.exec(hash);
  if (match?.[1] === "agents" && botIds.has(match[2])) return { view: "directory", kind: "bot", id: match[2], hash: `#agents/${encodeURIComponent(match[2])}` };
  if (match?.[1] === "rooms" && roomIds.has(match[2])) return { view: "directory", kind: "room", id: match[2], hash: `#rooms/${encodeURIComponent(match[2])}` };
  return { view: "executions", runId: null, hash: "#executions" };
}

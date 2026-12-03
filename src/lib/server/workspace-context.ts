import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const baseDataDir = () => resolve(/*turbopackIgnore: true*/ process.env.OPENCREWBOT_DATA_DIR || "./data");

export interface WorkspaceContext {
  id: string;
  dataDir: string;
}

const storage = new AsyncLocalStorage<WorkspaceContext>();
export const currentWorkspace = () => storage.getStore();
export const workspaceId = () => storage.getStore()?.id ?? "owner";
export const workspaceDataDir = () => storage.getStore()?.dataDir ?? baseDataDir();

/** Run a request in the visitor's private storage namespace. The raw cookie is never used as a path. */
export function withVisitorWorkspace<T>(visitor: string | undefined, fn: () => Promise<T>): Promise<T> {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") return fn();
  if (!visitor || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(visitor)) throw new Error("Your visitor workspace could not be opened. Refresh the page to start a new session.");
  const id = createHash("sha256").update(visitor).digest("hex").slice(0, 32);
  const dataDir = join(baseDataDir(), "visitors", id);
  mkdirSync(dataDir, { recursive: true });
  return storage.run({ id, dataDir }, fn);
}

export function withWorkspace<T>(context: WorkspaceContext, fn: () => Promise<T>): Promise<T> {
  return storage.run(context, fn);
}

export function knownVisitorWorkspaces(): WorkspaceContext[] {
  const root = join(baseDataDir(), "visitors");
  if (!storage.getStore()) {
    try {
      return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && /^[0-9a-f]{32}$/.test(entry.name))
        .map((entry) => ({ id: entry.name, dataDir: join(root, entry.name) }));
    } catch { return []; }
  }
  return [];
}

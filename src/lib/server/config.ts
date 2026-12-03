import { existsSync, mkdirSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import type { AppStatus } from "@/lib/shared/types";
import { workspaceDataDir } from "./workspace-context.ts";
import { cachedVisitorCredential } from "./provider-credentials.ts";

// The data folder is chosen at runtime, so keep the bundler from tracing it.
export const DATA_DIR = resolve(/*turbopackIgnore: true*/ process.env.OPENCREWBOT_DATA_DIR || "./data");
export const WORKSPACES_DIR = resolve(DATA_DIR, "workspaces");
mkdirSync(WORKSPACES_DIR, { recursive: true });

// The app was called CrewRoom before; carry an existing database over once.
const APP_DB_PATH = resolve(DATA_DIR, "opencrewbot.db");
const LEGACY_DB_PATH = resolve(DATA_DIR, "crewroom.db");
if (!existsSync(APP_DB_PATH) && existsSync(LEGACY_DB_PATH)) renameSync(LEGACY_DB_PATH, APP_DB_PATH);

export const APP_DB_URL = `file:${APP_DB_PATH}`;
export const MASTRA_DB_URL = `file:${resolve(DATA_DIR, "mastra.db")}`;
export const appDbUrl = () => `file:${resolve(workspaceDataDir(), "opencrewbot.db")}`;
export const mastraDbUrl = () => `file:${resolve(workspaceDataDir(), "mastra.db")}`;
export const appDataDir = workspaceDataDir;

/** The single local owner every bot thread belongs to. */
export const OWNER_ID = "owner";

export const keys = {
  nebius: () => process.env.OPENCREWBOT_PUBLIC_DEMO !== "1" && Boolean(process.env.NEBIUS_API_KEY),
  tavily: () => process.env.OPENCREWBOT_PUBLIC_DEMO === "1" ? Boolean(cachedVisitorCredential("tavily")?.apiKey) : Boolean(process.env.TAVILY_API_KEY),
  jev: () => process.env.OPENCREWBOT_PUBLIC_DEMO === "1" ? Boolean(cachedVisitorCredential("typesafe")?.apiKey) : Boolean(process.env.TYPESAFE_API_KEY),
  browserbase: () => process.env.OPENCREWBOT_PUBLIC_DEMO === "1" ? Boolean(cachedVisitorCredential("browserbase")?.apiKey) : Boolean(process.env.BROWSERBASE_API_KEY),
  composio: () => Boolean(process.env.COMPOSIO_API_KEY),
  openaiCompatible: () => process.env.OPENCREWBOT_PUBLIC_DEMO !== "1" && Boolean(process.env.OPENCREWBOT_OPENAI_COMPATIBLE_API_KEY && process.env.OPENCREWBOT_OPENAI_COMPATIBLE_BASE_URL),
};

/** Without a Nebius key, bots run on a scripted local model so the UI still works. */
/** MOCK is selected only when no owner-configured live provider is available. */
export const isMock = () => process.env.OPENCREWBOT_PUBLIC_DEMO === "1" || !keys.nebius() && !keys.openaiCompatible() && process.env.OPENCREWBOT_OLLAMA_ENABLED !== "1";

export type ExecutionMode = "mock" | "live";

/** Task execution is local/mock unless the owner explicitly selects live mode. */
export function configuredExecutionMode(): ExecutionMode {
  const value = process.env.OPENCREWBOT_EXECUTION_MODE ?? "mock";
  if (value !== "mock" && value !== "live") throw new Error("OPENCREWBOT_EXECUTION_MODE must be 'mock' or 'live'.");
  return value;
}

export function appStatus(): AppStatus {
  return {
    mock: isMock(),
    keys: { nebius: keys.nebius(), tavily: keys.tavily(), jev: keys.jev(), browserbase: keys.browserbase(), composio: keys.composio() },
    dataDir: DATA_DIR,
  };
}

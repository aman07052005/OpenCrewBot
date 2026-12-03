import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { InputError } from "./errors.ts";
import { workspaceId } from "./workspace-context.ts";

export type VisitorProviderConfig =
  | { providerId: "nebius"; apiKey: string; models: string[] }
  | { providerId: "openai-compatible"; apiKey: string; baseURL: string; models: string[] }
  | { providerId: "tavily"; apiKey: string }
  | { providerId: "browserbase"; apiKey: string; projectId?: string }
  | { providerId: "typesafe"; apiKey: string };

export type VisitorCredentialId = VisitorProviderConfig["providerId"];
export type VisitorModelProviderConfig = Extract<VisitorProviderConfig, { models: string[] }>;

const CREDENTIAL_IDS: VisitorCredentialId[] = ["nebius", "openai-compatible", "tavily", "browserbase", "typesafe"];
const settingKey = (providerId: VisitorCredentialId) => `visitor.provider.${providerId}`;
const credentialCache = new Map<string, Partial<Record<VisitorCredentialId, VisitorProviderConfig>>>();

export function cachedVisitorCredential(id: VisitorCredentialId): VisitorProviderConfig | undefined {
  return process.env.OPENCREWBOT_PUBLIC_DEMO === "1" ? credentialCache.get(workspaceId())?.[id] : undefined;
}

export async function loadVisitorCredentials(): Promise<void> {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") return;
  if (credentialCache.has(workspaceId())) return;
  const { getSetting } = await import("./db.ts");
  const loaded: Partial<Record<VisitorCredentialId, VisitorProviderConfig>> = {};
  for (const id of CREDENTIAL_IDS) {
    const stored = await getSetting<string>(settingKey(id));
    if (stored) loaded[id] = decrypt(stored);
  }
  credentialCache.set(workspaceId(), loaded);
}

function encryptionKey(): Buffer {
  const secret = process.env.OPENCREWBOT_CREDENTIALS_KEY;
  if (!secret || secret.length < 32) throw new InputError("The server is missing OPENCREWBOT_CREDENTIALS_KEY. Provider keys are stored encrypted, so an administrator must configure this Railway variable first.");
  return createHash("sha256").update(secret).digest();
}

function encrypt(value: VisitorProviderConfig): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

function decrypt(value: string): VisitorProviderConfig {
  try {
    const [version, iv, tag, ciphertext] = value.split(".");
    if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("Invalid credential envelope");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8")) as VisitorProviderConfig;
  } catch {
    throw new InputError("Saved provider credentials could not be decrypted. Check OPENCREWBOT_CREDENTIALS_KEY and restore its original value.");
  }
}

export function parseVisitorProviderConfig(input: unknown): VisitorProviderConfig {
  if (!input || typeof input !== "object") throw new InputError("Expected provider settings.");
  const value = input as Record<string, unknown>;
  if (!CREDENTIAL_IDS.includes(value.providerId as VisitorCredentialId)) throw new InputError("Choose a supported provider or integration.");
  const providerId = value.providerId as VisitorCredentialId;
  if (typeof value.apiKey !== "string" || value.apiKey.trim().length < 8 || value.apiKey.length > 4096) throw new InputError("Enter a valid provider API key.");
  if (providerId === "tavily" || providerId === "typesafe" || providerId === "browserbase") {
    if (providerId === "browserbase" && value.projectId !== undefined && (typeof value.projectId !== "string" || value.projectId.length > 200 || !/^[A-Za-z0-9_-]+$/.test(value.projectId))) throw new InputError("Browserbase project ID is invalid.");
    if (providerId === "browserbase") return { providerId, apiKey: value.apiKey, ...(typeof value.projectId === "string" && value.projectId ? { projectId: value.projectId } : {}) };
    return { providerId, apiKey: value.apiKey };
  }
  let models: string[];
  if (providerId === "nebius") {
    models = [];
  } else {
    if (typeof value.baseURL !== "string" || value.baseURL.length > 500) throw new InputError("Enter a valid HTTPS provider URL.");
    let url: URL;
    try { url = new URL(value.baseURL); } catch { throw new InputError("Enter a valid HTTPS provider URL."); }
    if (url.protocol !== "https:" || url.username || url.password || url.hostname === "localhost" || url.hostname === "127.0.0.1") throw new InputError("Provider URLs must use HTTPS and cannot contain credentials or point to localhost.");
    if (!Array.isArray(value.models) || value.models.length < 1 || value.models.length > 100 || !value.models.every((model) => typeof model === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(model.trim()))) throw new InputError("Enter between one and 100 valid model IDs.");
    models = [...new Set((value.models as string[]).map((model) => model.trim()))];
    return { providerId, apiKey: value.apiKey, baseURL: url.toString().replace(/\/$/, ""), models };
  }
  return { providerId, apiKey: value.apiKey, models };
}

export async function saveVisitorProvider(input: unknown): Promise<{ providerId: VisitorCredentialId; configured: true }> {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") throw new InputError("Visitor provider credentials are only available in visitor workspaces.");
  const config = parseVisitorProviderConfig(input);
  const { setSetting } = await import("./db.ts");
  await setSetting(settingKey(config.providerId), encrypt(config));
  const cache = credentialCache.get(workspaceId()) ?? {};
  credentialCache.set(workspaceId(), { ...cache, [config.providerId]: config });
  return { providerId: config.providerId, configured: true };
}

export function visitorProvider(providerId: "nebius" | "openai-compatible"): Promise<VisitorModelProviderConfig | undefined>;
export function visitorProvider(providerId: "tavily" | "browserbase" | "typesafe"): Promise<VisitorProviderConfig | undefined>;
export async function visitorProvider(providerId: VisitorCredentialId): Promise<VisitorProviderConfig | undefined> {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") return undefined;
  const cached = cachedVisitorCredential(providerId);
  if (cached) return cached;
  const { getSetting } = await import("./db.ts");
  const stored = await getSetting<string>(settingKey(providerId));
  if (!stored) return undefined;
  const config = decrypt(stored);
  credentialCache.set(workspaceId(), { ...(credentialCache.get(workspaceId()) ?? {}), [providerId]: config });
  return config;
}

export async function visitorProviderStatus(): Promise<{ nebius: { configured: boolean; models: string[] }; "openai-compatible": { configured: boolean; models: string[] } }> {
  const [nebius, compatible] = await Promise.all([visitorProvider("nebius"), visitorProvider("openai-compatible")]);
  return {
    nebius: { configured: Boolean(nebius), models: nebius?.models ?? [] },
    "openai-compatible": { configured: Boolean(compatible), models: compatible?.models ?? [] },
  };
}

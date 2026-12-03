// What the API routes call. Keeps validation and side effects in one place.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Bot, BotInput, ChatMessage, ConversationId, ConversationSummary, Room, RoomInput } from "@/lib/shared/types";
import { appDataDir } from "./config";
import { workspaceId } from "./workspace-context";
import { InputError } from "./errors";
import * as store from "./db";
import { publish } from "./bus";
import { DEFAULT_MODEL } from "./models";
import { deleteWorkspace, writeMemory } from "./memory-files";
import { forgetConversation, resetBot, runTurn, runningBots, stopConversation } from "./runtime";
import { messagePreview } from "@/lib/shared/preview";
import { roomConversationId, runRoom } from "./rooms";
import { recoverExecutionRuns } from "./execution-engine";
import { executionTaskExecutor } from "./execution-adapter";
import { AgentFactoryMetadataSchema, AgentToolsSchema } from "./agent-factory";
import { createBotRecord } from "./bot-creation";
import { validateModelConfig } from "./model-routing";
import { SEEDED_AGENT_EXECUTABLE_SKILLS } from "../shared/seeded-agent-skills";

export { InputError };

// ── seeding and restart cleanup (once per process) ──────────────────────

const g = globalThis as unknown as { __opencrewbotBoots?: Map<string, Promise<void>> };

function seededAgentConfig(handle: string, memoryEnabled: boolean, templateId = `seed-${handle}`) {
  return {
    source: "template" as const,
    generationMode: "template" as const,
    templateId,
    creationRequest: `Built-in OpenCrewBot ${handle} profile`,
    skillIds: [...(SEEDED_AGENT_EXECUTABLE_SKILLS[handle] ?? [])],
    memory: { enabled: memoryEnabled, storage: "markdown" as const },
    expectedOutputFormat: "Clear, structured work matching the task instructions",
  };
}

export function boot(): Promise<void> {
  const boots = (g.__opencrewbotBoots ??= new Map());
  const key = workspaceId();
  let current = boots.get(key);
  if (current) return current;
  current = (async () => {
    await sweepInterrupted();
    await seed();
    await seedPublicDemo();
    await recoverExecutionRuns(await store.db(), executionTaskExecutor);
  })();
  boots.set(key, current);
  return current;
}

/** A turn that was streaming when the server stopped can't resume. Say so. */
async function sweepInterrupted() {
  const client = await store.db();
  const rows = await client.execute(`SELECT data FROM messages WHERE data LIKE '%"status":"streaming"%'`);
  for (const r of rows.rows) {
    const m = JSON.parse(String(r.data)) as ChatMessage;
    if (m.status !== "streaming") continue;
    m.status = "stopped";
    m.error = "Interrupted by a server restart.";
    for (const p of m.parts) if (p.kind === "tool" && (p.status === "running" || p.status === "awaiting-approval")) p.status = "denied";
    await store.saveMessage(m);
  }
}

async function seed() {
  const seedMarker = join(appDataDir(), ".seeded");
  if (existsSync(seedMarker)) {
    await ensureBaseSeedAgentSkills();
    return;
  }
  const tools = { webSearch: true, memory: true, codeMode: false, browser: false, askUser: true };
  const scout = await createBot({
    name: "Scout",
    title: "Research",
    description: "Finds things out on the web and comes back with sourced answers.",
    instructions:
      "Research before answering anything time-sensitive. Search, read the best two or three sources, then answer with the URLs you used. Say plainly when sources disagree or you couldn't verify something.",
    emoji: "🔭",
    color: "#2f7df6",
    model: DEFAULT_MODEL,
    tools: { ...tools, codeMode: true },
    agentConfig: seededAgentConfig("scout", true),
    approval: "ask",
    pinned: true,
  });
  const quill = await createBot({
    name: "Quill",
    title: "Writing",
    description: "Turns notes and research into clear posts, docs and emails.",
    instructions:
      "Write in plain, specific language. Match the person's voice once you know it, and keep their style preferences in memory. Offer one tight draft, not three options.",
    emoji: "✒️",
    color: "#e0663d",
    model: DEFAULT_MODEL,
    tools: { ...tools, webSearch: false },
    agentConfig: seededAgentConfig("quill", true),
    approval: "ask",
    pinned: false,
  });
  const atlas = await createBot({
    name: "Atlas",
    title: "Planning",
    description: "Breaks goals into steps, keeps track of decisions, and pulls in teammates.",
    instructions:
      "Turn vague goals into a short, ordered plan with owners. Keep decisions and open questions in memory. In rooms, hand research to @scout and drafting to @quill.",
    emoji: "🧭",
    color: "#1f9d6b",
    model: DEFAULT_MODEL,
    tools,
    agentConfig: seededAgentConfig("atlas", true),
    approval: "ask",
    pinned: false,
  });
  await createRoom({
    name: "Studio",
    topic: "Content and launches",
    emoji: "🎬",
    memberIds: [atlas.id, scout.id, quill.id],
    leadId: atlas.id,
    responder: "auto",
    pinned: true,
  });
  writeFileSync(seedMarker, new Date().toISOString());
}

/** Add executable skill metadata to the original built-in bots on existing databases. */
async function ensureBaseSeedAgentSkills(): Promise<void> {
  const profiles = [
    { handle: "scout", title: "Research", description: "Finds things out on the web and comes back with sourced answers." },
    { handle: "quill", title: "Writing", description: "Turns notes and research into clear posts, docs and emails." },
    { handle: "atlas", title: "Planning", description: "Breaks goals into steps, keeps track of decisions, and pulls in teammates." },
  ];
  const bots = await store.listBots();
  for (const profile of profiles) {
    const bot = bots.find((item) => item.handle === profile.handle && item.title === profile.title && item.description === profile.description);
    if (!bot || bot.agentConfig) continue;
    await store.saveBot({ ...bot, agentConfig: seededAgentConfig(profile.handle, bot.tools.memory) });
  }
}

// ── bots ────────────────────────────────────────────────────────────────

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "bot";
}

async function uniqueHandle(wanted: string, exceptId?: string): Promise<string> {
  const taken = new Set((await store.listBots()).filter((b) => b.id !== exceptId).map((b) => b.handle));
  const base = slug(wanted);
  let handle = base;
  for (let n = 2; taken.has(handle) || ["everyone", "all"].includes(handle); n++) handle = `${base}${n}`;
  return handle;
}

function validateBot(input: Partial<BotInput>) {
  if (input.name !== undefined && !input.name.trim()) throw new InputError("A bot needs a name.");
  if (input.name && input.name.length > 40) throw new InputError("Keep the name under 40 characters.");
  if (input.title !== undefined && (typeof input.title !== "string" || input.title.length > 40)) throw new InputError("Keep the role under 40 characters.");
  if (input.description !== undefined && (typeof input.description !== "string" || input.description.length > 200)) throw new InputError("Keep the description under 200 characters.");
  if (input.instructions && input.instructions.length > 8000) throw new InputError("Instructions are limited to 8,000 characters.");
  if (input.model !== undefined && (typeof input.model !== "string" || !input.model.trim() || input.model.length > 200)) throw new InputError("Choose a valid model ID.");
  if (input.modelConfig !== undefined) { try { validateModelConfig(input.modelConfig); } catch (error) { throw new InputError(error instanceof Error ? error.message : "Model configuration is invalid."); } }
  if (input.approval !== undefined && !["ask", "controlled", "full"].includes(input.approval)) throw new InputError("Permission level must be Ask First, Controlled Access, or Full access.");
  if (input.tools !== undefined) {
    const tools = AgentToolsSchema.safeParse(input.tools);
    if (!tools.success) throw new InputError("Tool settings must use the supported OpenCrewBot tools.");
  }
  if (input.permissionPolicy !== undefined) {
    const policy = input.permissionPolicy;
    const operations = new Set(["simulated.email.send", "github.public.read", "mcp.read.invoke"]);
    if (!Array.isArray(policy.preapprovedOperations) || !policy.preapprovedOperations.every((item) => operations.has(item)) || !Array.isArray(policy.allowedDestinations) || !policy.allowedDestinations.every((item) => /^[a-z0-9.-]+$/i.test(item)) || !Number.isInteger(policy.maxActionsPerDay) || policy.maxActionsPerDay < 0 || policy.maxActionsPerDay > 1000) throw new InputError("Permission policy must contain supported operations, safe destination domains, and a daily limit from 0 to 1000.");
  }
  if (input.agentConfig !== undefined) {
    const agentConfig = AgentFactoryMetadataSchema.safeParse(input.agentConfig);
    if (!agentConfig.success) throw new InputError("Agent Factory metadata is invalid.");
    if (input.tools && agentConfig.data.memory.enabled !== input.tools.memory) throw new InputError("Memory metadata must match the Memory tool setting.");
  }
}

export async function createBot(input: BotInput): Promise<Bot> {
  validateBot(input);
  return createBotRecord(input, {
    listBots: store.listBots,
    saveBot: store.saveBot,
    writeMemory,
    publishBotsChanged: () => publish({ type: "bots-changed" }),
  });
}

export async function updateBot(id: string, patch: Partial<BotInput>): Promise<Bot> {
  const bot = await store.getBot(id);
  if (!bot) throw new InputError("That bot doesn't exist.");
  validateBot(patch);
  const next: Bot = {
    ...bot,
    ...patch,
    id: bot.id,
    createdAt: bot.createdAt,
    tools: { ...bot.tools, ...(patch.tools ?? {}) },
    handle: patch.handle !== undefined || patch.name !== undefined ? await uniqueHandle(patch.handle || patch.name || bot.handle, id) : bot.handle,
  };
  validateBot(next);
  await store.saveBot(next);
  await resetBot(id);
  publish({ type: "bots-changed" });
  return next;
}

export async function deleteBot(id: string): Promise<void> {
  await stopConversation(`dm:${id}`);
  await resetBot(id);
  await store.deleteBotRow(id);
  await store.clearMessages(`dm:${id}`);
  for (const room of await store.listRooms()) {
    if (!room.memberIds.includes(id)) continue;
    const memberIds = room.memberIds.filter((m) => m !== id);
    await store.saveRoom({ ...room, memberIds, leadId: room.leadId === id ? (memberIds[0] ?? null) : room.leadId });
  }
  deleteWorkspace(id);
  publish({ type: "bots-changed" });
  publish({ type: "rooms-changed" });
}

// ── rooms ───────────────────────────────────────────────────────────────

async function cleanRoomInput<T extends Partial<RoomInput>>(input: T): Promise<T> {
  if (input.name !== undefined && !input.name.trim()) throw new InputError("A room needs a name.");
  if (input.memberIds) {
    const known = new Set((await store.listBots()).map((b) => b.id));
    input.memberIds = [...new Set(input.memberIds)].filter((id) => known.has(id));
  }
  return input;
}

export async function createRoom(input: RoomInput): Promise<Room> {
  const clean = await cleanRoomInput(input);
  const room: Room = {
    ...clean,
    id: randomUUID().slice(0, 8),
    name: clean.name.trim(),
    leadId: clean.leadId && clean.memberIds.includes(clean.leadId) ? clean.leadId : (clean.memberIds[0] ?? null),
    createdAt: new Date().toISOString(),
  };
  await store.saveRoom(room);
  publish({ type: "rooms-changed" });
  return room;
}

export async function updateRoom(id: string, patch: Partial<RoomInput>): Promise<Room> {
  const room = await store.getRoom(id);
  if (!room) throw new InputError("That room doesn't exist.");
  const clean = await cleanRoomInput(patch);
  const next: Room = { ...room, ...clean, id: room.id, createdAt: room.createdAt };
  if (!next.leadId || !next.memberIds.includes(next.leadId)) next.leadId = next.memberIds[0] ?? null;
  await store.saveRoom(next);
  publish({ type: "rooms-changed" });
  return next;
}

export async function deleteRoom(id: string): Promise<void> {
  const conversationId = roomConversationId(id);
  await stopConversation(conversationId);
  await store.deleteRoomRow(id);
  await store.clearMessages(conversationId);
  publish({ type: "rooms-changed" });
}

// ── conversations ───────────────────────────────────────────────────────

function parseConversation(conversationId: ConversationId): { kind: "dm" | "room"; id: string } {
  const [kind, id] = conversationId.split(":");
  if ((kind !== "dm" && kind !== "room") || !id) throw new InputError("Unknown conversation.");
  return { kind, id };
}

export async function sendMessage(conversationId: ConversationId, text: string): Promise<ChatMessage> {
  const content = text.trim();
  if (!content) throw new InputError("Type a message first.");
  if (content.length > 20000) throw new InputError("Messages are limited to 20,000 characters.");
  const { kind, id } = parseConversation(conversationId);

  const bot = kind === "dm" ? await store.getBot(id) : null;
  const room = kind === "room" ? await store.getRoom(id) : null;
  if (kind === "dm" && !bot) throw new InputError("That bot doesn't exist.");
  if (kind === "room" && !room) throw new InputError("That room doesn't exist.");
  if (room && room.memberIds.length === 0) throw new InputError("Add at least one bot to this room first.");

  const message: ChatMessage = {
    id: randomUUID(),
    conversationId,
    role: "user",
    createdAt: new Date().toISOString(),
    status: "done",
    parts: [{ kind: "text", text: content }],
  };
  await store.saveMessage(message);
  await store.markRead(conversationId);
  publish({ type: "message", message });

  // The reply streams over SSE; the request returns as soon as it's queued.
  if (bot) void runTurn({ bot, conversationId, content }).catch(() => {});
  if (room) void runRoom(room, message).catch(() => {});
  return message;
}

export async function clearConversation(conversationId: ConversationId): Promise<void> {
  parseConversation(conversationId);
  await stopConversation(conversationId);
  await store.clearMessages(conversationId);
  await store.bumpGeneration(conversationId);
  forgetConversation(conversationId);
}

export async function summaries(): Promise<ConversationSummary[]> {
  const [bots, rooms, last, unread] = await Promise.all([store.listBots(), store.listRooms(), store.lastMessages(), store.unreadCounts()]);
  const names = new Map(bots.map((b) => [b.id, b.name]));
  const ids = [...bots.map((b) => `dm:${b.id}`), ...rooms.map((r) => roomConversationId(r.id))];
  return ids.map((id) => {
    const m = last.get(id);
    return {
      id,
      running: runningBots(id),
      unread: unread.get(id) ?? 0,
      lastMessage: m
        ? {
            text: messagePreview(m),
            createdAt: m.createdAt,
            author: m.role === "user" ? "You" : (names.get(m.botId ?? "") ?? "Bot"),
          }
        : undefined,
    };
  });
}


// Synthetic reviewer content. Runs only on the isolated public demo.
async function seedPublicDemo(): Promise<void> {
  if (process.env.OPENCREWBOT_PUBLIC_DEMO !== "1") return;

  const marker = "public-demo-content-v1";

  const specs = [
    {
      id: "a9000001", name: "Spark", title: "Marketing Strategist",
      description: "Synthetic demo agent for market intelligence and campaign planning.",
      emoji: "📣", color: "#e47931",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.spark]
    },
    {
      id: "a9000002", name: "Forge", title: "Development Engineer",
      description: "Synthetic demo agent for code review and development planning.",
      emoji: "🛠️", color: "#5485e8",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.forge]
    },
    {
      id: "a9000003", name: "Cipher", title: "Business Analyst",
      description: "Synthetic demo agent for business metrics and structured data analysis.",
      emoji: "📊", color: "#9a70de",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.cipher]
    },
    {
      id: "a9000004", name: "Ledger", title: "Financial Analyst",
      description: "Synthetic demo agent for financial models and business forecasts.",
      emoji: "💹", color: "#299b82",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.ledger]
    },
    {
      id: "a9000005", name: "Sentinel", title: "Quality Reviewer",
      description: "Synthetic demo agent for quality assurance and risk reviews.",
      emoji: "🛡️", color: "#6c83a3",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.sentinel]
    },
    {
      id: "a9000006", name: "Beacon", title: "Outreach Specialist",
      description: "Synthetic demo agent for lead qualification and outreach drafting.",
      emoji: "🎯", color: "#d65b7c",
      skills: [...SEEDED_AGENT_EXECUTABLE_SKILLS.beacon]
    }
  ];

  const existing = await store.listBots();
  const handles = new Set(existing.map(b => b.handle));

  for (const item of specs) {
    const handle = item.name.toLowerCase();
    if (handles.has(handle)) continue;

    const bot: Bot = {
      id: item.id,
      name: item.name,
      handle,
      title: item.title,
      description: item.description,
      instructions:
        "This is a synthetic public demonstration profile. " +
        "Do not claim access to live research, accounts, or private data.",
      emoji: item.emoji,
      color: item.color,
      model: DEFAULT_MODEL,
      tools: {
        webSearch: false,
        memory: true,
        codeMode: false,
        browser: false,
        askUser: true
      },
      connections: [],
      approval: "ask",
      pinned: false,
      createdAt: new Date().toISOString(),
      agentConfig: {
        source: "template",
        generationMode: "template",
        templateId: "public-demo",
        creationRequest: "Synthetic reviewer demonstration.",
        skillIds: item.skills,
        memory: { enabled: true, storage: "markdown" },
        expectedOutputFormat: "Structured demonstration summary"
      }
    };

    await store.saveBot(bot);
  }

  await ensurePublicDemoAgentSkills(specs.map((item) => ({ id: item.id, handle: item.name.toLowerCase(), skills: item.skills })));

  const bots = await store.listBots();
  const get = (name: string) => {
    const bot = bots.find(b => b.name === name);
    if (!bot) throw new Error("Missing demo agent: " + name);
    return bot.id;
  };

  const roomSpecs = [
    {
      id: "b9000001",
      name: "Market Intelligence",
      topic: "Synthetic demo: university market research and competitor comparison",
      emoji: "🔎",
      members: ["Scout", "Spark", "Cipher"],
      lead: "Spark"
    },
    {
      id: "b9000002",
      name: "Marketing Campaign",
      topic: "Synthetic demo: student recruitment and outreach planning",
      emoji: "📣",
      members: ["Spark", "Quill", "Beacon"],
      lead: "Spark"
    },
    {
      id: "b9000003",
      name: "Business Analytics",
      topic: "Synthetic demo: admissions funnel and financial analysis",
      emoji: "📈",
      members: ["Cipher", "Ledger", "Atlas"],
      lead: "Cipher"
    },
    {
      id: "b9000004",
      name: "Development Team",
      topic: "Synthetic demo: code review and engineering improvements",
      emoji: "💻",
      members: ["Forge", "Sentinel", "Atlas"],
      lead: "Forge"
    }
  ];

  const existingRooms = await store.listRooms();
  const studio = existingRooms.find(r => r.name === "Studio");

  for (let i = 0; i < roomSpecs.length; i++) {
    const item = roomSpecs[i];

    const alreadyExists = existingRooms.find(r => r.name === item.name);
    if (alreadyExists) continue;

    const room: Room = {
      id: i === 0 && studio ? studio.id : item.id,
      name: item.name,
      topic: item.topic,
      emoji: item.emoji,
      memberIds: item.members.map(get),
      leadId: get(item.lead),
      responder: "auto",
      pinned: i === 0,
      createdAt: i === 0 && studio
        ? studio.createdAt
        : new Date().toISOString()
    };

    await store.saveRoom(room);
  }

  await store.setSetting(marker, true);
}

async function ensurePublicDemoAgentSkills(seeds: Array<{ id: string; handle: string; skills: string[] }>): Promise<void> {
  const bots = await store.listBots();
  for (const seed of seeds) {
    const bot = bots.find((item) => item.id === seed.id || (item.handle === seed.handle && item.agentConfig?.templateId === "public-demo"));
    if (!bot) continue;
    const current = bot.agentConfig;
    if (current?.skillIds.length === seed.skills.length && seed.skills.every((id) => current.skillIds.includes(id))) continue;
    await store.saveBot({
      ...bot,
      agentConfig: current
        ? { ...current, skillIds: [...seed.skills] }
        : seededAgentConfig(seed.handle, bot.tools.memory, "public-demo"),
    });
  }
}

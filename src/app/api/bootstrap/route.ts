import { connection } from "next/server";
import { appStatus } from "@/lib/server/config";
import { listBots, listRooms } from "@/lib/server/db";
import { handle } from "@/lib/server/http";
import { listModels } from "@/lib/server/models";
import { summaries } from "@/lib/server/service";
import { liveViews } from "@/lib/server/browserbase";
import { EXECUTABLE_SKILL_IDS } from "@/lib/shared/agent-skills";

export async function GET() {
  await connection();
  return handle(async () => {
    const publicDemo = process.env.OPENCREWBOT_PUBLIC_DEMO === "1";
    if (!publicDemo) {
      const [bots, rooms, conversations, models] = await Promise.all([listBots(), listRooms(), summaries(), listModels()]);
      return { status: appStatus(), bots, rooms, conversations, models, liveViews: liveViews() };
    }
    const [bots, rooms] = await Promise.all([listBots(), listRooms()]);
    const demoBots = bots.filter((bot) => ["scout", "quill", "atlas"].includes(bot.handle)).map((bot) => ({
      id: bot.id,
      name: bot.handle === "scout" ? "Scout" : bot.handle === "quill" ? "Quill" : "Atlas",
      handle: bot.handle,
      title: bot.handle === "scout" ? "Research" : bot.handle === "quill" ? "Writing" : "Planning",
      description: "Seeded public demo agent for deterministic workflows.",
      instructions: "",
      emoji: bot.handle === "scout" ? "🔭" : bot.handle === "quill" ? "✒️" : "🧭",
      color: bot.handle === "scout" ? "#2f7df6" : bot.handle === "quill" ? "#e0663d" : "#1f9d6b",
      model: "mock",
      tools: { webSearch: false, memory: false, codeMode: false, browser: false, askUser: false },
      connections: [],
      approval: "ask" as const,
      agentConfig: { source: "template" as const, generationMode: "mock" as const, creationRequest: "", skillIds: [...EXECUTABLE_SKILL_IDS], memory: { enabled: false, storage: "markdown" as const }, expectedOutputFormat: "JSON" },
      pinned: bot.pinned,
      createdAt: bot.createdAt,
    }));
    const demoBotIds = new Set(demoBots.map((bot) => bot.id));
    const demoRooms = rooms.filter((room) => room.name === "Studio" && room.memberIds.every((id) => demoBotIds.has(id))).map((room) => ({
      ...room,
      name: "Studio",
      topic: "Content and launches",
      emoji: "🎬",
      pinned: true,
      responder: "auto" as const,
    }));
    return {
      status: { mock: true, publicDemo: true, keys: { nebius: false, tavily: false, jev: false, browserbase: false, composio: false }, dataDir: "" },
      bots: demoBots,
      rooms: demoRooms,
      conversations: [],
      models: [],
      liveViews: {},
    };
  });
}

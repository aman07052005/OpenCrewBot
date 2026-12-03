import { connection } from "next/server";
import { appStatus } from "@/lib/server/config";
import { listBots, listRooms } from "@/lib/server/db";
import { handle } from "@/lib/server/http";
import { listModels } from "@/lib/server/models";
import { summaries } from "@/lib/server/service";
import { liveViews } from "@/lib/server/browserbase";
import { EXECUTABLE_SKILL_IDS } from "@/lib/shared/agent-skills";

const demoRoles: Record<string, { name: string; title: string; description: string; emoji: string; color: string; skillIds: string[] }> = {
  scout: { name: "Scout", title: "Research", description: "Finds things out using supplied evidence and prepares clear research summaries.", emoji: "🔭", color: "#2f7df6", skillIds: ["skill.market-research"] },
  quill: { name: "Quill", title: "Writing", description: "Turns notes and research into clear drafts, presentations and emails.", emoji: "✒️", color: "#e0663d", skillIds: ["skill.email-drafting", "skill.presentation-creation"] },
  atlas: { name: "Atlas", title: "Planning", description: "Breaks goals into steps, assigns work and coordinates the synthetic team.", emoji: "🧭", color: "#1f9d6b", skillIds: [...EXECUTABLE_SKILL_IDS] },
  spark: { name: "Spark", title: "Marketing Strategist", description: "Synthetic demo agent for market intelligence and campaign planning.", emoji: "📣", color: "#e47931", skillIds: ["skill.market-research", "skill.competitor-analysis"] },
  forge: { name: "Forge", title: "Development Engineer", description: "Synthetic demo agent for read-only code review and development planning.", emoji: "🛠️", color: "#5485e8", skillIds: ["skill.code-review"] },
  cipher: { name: "Cipher", title: "Business Analyst", description: "Synthetic demo agent for business metrics and structured data analysis.", emoji: "📊", color: "#9a70de", skillIds: ["skill.data-analysis"] },
  ledger: { name: "Ledger", title: "Financial Analyst", description: "Synthetic demo agent for financial models and business forecasts.", emoji: "💹", color: "#299b82", skillIds: ["skill.financial-modelling"] },
  sentinel: { name: "Sentinel", title: "Quality Reviewer", description: "Synthetic demo agent for quality assurance and risk reviews.", emoji: "🛡️", color: "#6c83a3", skillIds: ["skill.code-review"] },
  beacon: { name: "Beacon", title: "Outreach Specialist", description: "Synthetic demo agent for lead qualification and outreach drafting.", emoji: "🎯", color: "#d65b7c", skillIds: ["skill.lead-generation", "skill.email-drafting"] },
};
const publicHandles = new Set(Object.keys(demoRoles));
const publicRooms: Record<string, { topic: string; emoji: string }> = {
  "Market Intelligence": { topic: "Synthetic research and competitor comparison using supplied evidence.", emoji: "🔎" },
  "Marketing Campaign": { topic: "Synthetic student recruitment and outreach planning.", emoji: "📣" },
  "Business Analytics": { topic: "Synthetic admissions funnel and financial analysis.", emoji: "📈" },
  "Development Team": { topic: "Synthetic code review and engineering improvements.", emoji: "💻" },
};

export async function GET() {
  await connection();
  return handle(async () => {
    const publicDemo = process.env.OPENCREWBOT_PUBLIC_DEMO === "1";
    if (!publicDemo) {
      const [bots, rooms, conversations, models] = await Promise.all([listBots(), listRooms(), summaries(), listModels()]);
      return { status: appStatus(), bots, rooms, conversations, models, liveViews: liveViews() };
    }
    const [bots, rooms] = await Promise.all([listBots(), listRooms()]);
    const demoBots = bots.filter((bot) => publicHandles.has(bot.handle)).map((bot) => ({
      id: bot.id,
      name: demoRoles[bot.handle].name,
      handle: bot.handle,
      title: demoRoles[bot.handle].title,
      description: demoRoles[bot.handle].description,
      instructions: "",
      emoji: demoRoles[bot.handle].emoji,
      color: demoRoles[bot.handle].color,
      model: "mock",
      tools: { webSearch: false, memory: false, codeMode: false, browser: false, askUser: false },
      connections: [],
      approval: "ask" as const,
      agentConfig: { source: "template" as const, generationMode: "mock" as const, creationRequest: "", skillIds: demoRoles[bot.handle].skillIds, memory: { enabled: false, storage: "markdown" as const }, expectedOutputFormat: "JSON" },
      pinned: bot.handle === "scout",
      createdAt: "2026-01-01T00:00:00.000Z",
    }));
    const demoBotIds = new Set(demoBots.map((bot) => bot.id));
    const demoRooms = rooms.filter((room) => room.name in publicRooms && room.memberIds.every((id) => demoBotIds.has(id))).map((room) => {
      const presentation = publicRooms[room.name];
      const memberIds = room.memberIds.filter((id) => demoBotIds.has(id));
      return { id: room.id, name: room.name, topic: presentation.topic, emoji: presentation.emoji, memberIds, leadId: memberIds.includes(room.leadId ?? "") ? room.leadId : (memberIds[0] ?? null), responder: "auto" as const, pinned: room.name === "Market Intelligence", createdAt: "2026-01-01T00:00:00.000Z" };
    });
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

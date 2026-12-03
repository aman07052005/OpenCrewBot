import { connection } from "next/server";
import { AGENT_SKILLS } from "@/lib/shared/agent-skills";
import { handle } from "@/lib/server/http";

export async function GET() {
  await connection(); return handle(async () => ({ skills: AGENT_SKILLS.filter((skill) => skill.implemented) })); }

import type { ExecutableSkillId } from "./agent-skills";

/** Executable skills enabled for OpenCrewBot's nine built-in profiles. */
export const SEEDED_AGENT_EXECUTABLE_SKILLS: Readonly<Record<string, readonly ExecutableSkillId[]>> = {
  scout: ["skill.market-research", "skill.competitor-analysis"],
  quill: ["skill.presentation-creation", "skill.email-drafting"],
  atlas: ["skill.presentation-creation"],
  spark: ["skill.market-research", "skill.competitor-analysis"],
  forge: ["skill.code-review"],
  cipher: ["skill.data-analysis"],
  ledger: ["skill.financial-modelling"],
  sentinel: ["skill.code-review"],
  beacon: ["skill.lead-generation", "skill.email-drafting"],
};


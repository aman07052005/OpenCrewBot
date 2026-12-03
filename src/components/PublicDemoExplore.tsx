"use client";

import { AGENT_SKILLS } from "@/lib/shared/agent-skills";
import type { Bot, Room } from "@/lib/shared/types";

const skillLabel = (id: string) => AGENT_SKILLS.find((skill) => skill.id === id)?.label ?? id;

export function PublicDemoDirectory({ target, bots, rooms }: { target: { kind: "bot" | "room"; id: string } | null; bots: Bot[]; rooms: Room[] }) {
  const bot = target?.kind === "bot" ? bots.find((item) => item.id === target.id) : undefined;
  const room = target?.kind === "room" ? rooms.find((item) => item.id === target.id) : undefined;
  return <section className="h-full w-full overflow-y-auto bg-app p-5 md:p-8">
    <div className="mx-auto max-w-4xl">
      {bot ? <article className="rounded-2xl bg-side p-6 ring-1 ring-line">
        <p className="text-xs font-medium uppercase tracking-wider text-faint">Demo agent</p>
        <h1 className="mt-2 text-2xl font-semibold">{bot.name}</h1>
        <p className="mt-1 text-sm text-accent">{bot.title}</p>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-mute">{bot.description}</p>
        <h2 className="mt-7 text-sm font-semibold">Assigned skills</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{(bot.agentConfig?.skillIds ?? []).map((id) => <li key={id} className="rounded-full bg-raised px-3 py-1.5 text-xs text-ink">{skillLabel(id)}</li>)}</ul>
      </article> : room ? <article className="rounded-2xl bg-side p-6 ring-1 ring-line">
        <p className="text-xs font-medium uppercase tracking-wider text-faint">Demo room</p>
        <h1 className="mt-2 text-2xl font-semibold">{room.name}</h1>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-mute">{room.topic}</p>
        <h2 className="mt-7 text-sm font-semibold">Participants</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">{room.memberIds.map((id) => bots.find((item) => item.id === id)).filter((item): item is Bot => Boolean(item)).map((member) => <li key={member.id} className="rounded-xl bg-raised p-3"><span className="block text-sm font-medium">{member.name}</span><span className="mt-1 block text-xs text-mute">{member.title}</span></li>)}</ul>
      </article> : <div className="rounded-2xl bg-side p-6 text-sm text-mute ring-1 ring-line">Choose an agent or room from the sidebar to explore its public demo profile.</div>}
      <p className="mt-4 text-xs text-faint">Read-only synthetic demo profile.</p>
    </div>
  </section>;
}

export function PublicDemoSkills() {
  return <section className="h-full w-full overflow-y-auto bg-app p-5 md:p-8">
    <div className="mx-auto max-w-4xl">
      <header className="mb-5"><p className="text-xs font-medium uppercase tracking-wider text-faint">Reference</p><h1 className="mt-1 text-2xl font-semibold">Registered skills</h1><p className="mt-2 text-sm text-mute">Read-only list of skills registered in OpenCrewBot.</p></header>
      <ul className="grid gap-3 md:grid-cols-2">{AGENT_SKILLS.map((skill) => <li key={skill.id} className="rounded-2xl bg-side p-4 ring-1 ring-line"><div className="flex items-start justify-between gap-3"><h2 className="text-sm font-semibold">{skill.label}</h2><span className="shrink-0 rounded-full bg-raised px-2 py-1 text-[10px] text-mute">{skill.implemented ? "Available" : "Profile tag"}</span></div><p className="mt-2 text-sm leading-relaxed text-mute">{skill.description}</p></li>)}</ul>
    </div>
  </section>;
}

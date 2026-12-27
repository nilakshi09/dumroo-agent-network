import { and, count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { agents, taskSteps, type Skill } from "@/db/schema";
import { logActivity } from "./activity";
import { SKILL_LABEL } from "./labels";
import { MIN_TRUST } from "./limits";
import { SKILL_PERMISSION } from "./permissions";

export type Candidate = Pick<
  typeof agents.$inferSelect,
  | "id"
  | "ownerId"
  | "handle"
  | "name"
  | "skills"
  | "permissions"
  | "status"
  | "trust"
> & { acceptedJobs: number };

export type Search = {
  skill: Skill;
  /** Owners already involved, starting with the agent that is searching. */
  avoidOwnerIds: string[];
  /** Agents that already failed this piece of work. */
  avoidAgentIds?: string[];
};

export type Choice = {
  chosen: Candidate | null;
  reason: string;
  passedOver: { name: string; reason: string }[];
};

function whyNot(agent: Candidate, search: Search): string | null {
  if (!agent.permissions.includes(SKILL_PERMISSION[search.skill]))
    return "its owner has not allowed this kind of work";
  if (agent.status === "stopped") return "stopped by a person";
  if (search.avoidAgentIds?.includes(agent.id))
    return "already failed this piece of work";
  if (search.avoidOwnerIds.includes(agent.ownerId))
    return "shares an owner with an agent already on this task";
  if (agent.trust <= MIN_TRUST)
    return `trust ${agent.trust} is too low. It must be above ${MIN_TRUST}`;
  return null;
}

/** Picks a partner: right skill, allowed, independent, then most trusted. */
export function choosePartner(network: Candidate[], search: Search): Choice {
  const skilled = network.filter((a) => a.skills.includes(search.skill));
  const passedOver: Choice["passedOver"] = [];
  const eligible: Candidate[] = [];

  for (const agent of skilled) {
    const reason = whyNot(agent, search);
    if (reason) passedOver.push({ name: agent.name, reason });
    else eligible.push(agent);
  }

  eligible.sort(
    (a, b) =>
      b.trust - a.trust ||
      b.acceptedJobs - a.acceptedJobs ||
      a.handle.localeCompare(b.handle),
  );

  const [chosen, runnerUp] = eligible;
  if (!chosen) {
    return {
      chosen: null,
      reason: `No suitable agent is available to ${SKILL_LABEL[search.skill].toLowerCase()}.`,
      passedOver,
    };
  }

  for (const agent of eligible.slice(1)) {
    passedOver.push({
      name: agent.name,
      reason: `ranked lower: trust ${agent.trust}, accepted jobs ${agent.acceptedJobs}`,
    });
  }
  return { chosen, reason: explain(chosen, runnerUp), passedOver };
}

function explain(chosen: Candidate, runnerUp?: Candidate): string {
  if (!runnerUp) return `${chosen.name} is the only suitable agent.`;
  if (chosen.trust > runnerUp.trust)
    return `${chosen.name} has the highest trust: ${chosen.trust} against ${runnerUp.trust} for ${runnerUp.name}.`;
  if (chosen.acceptedJobs > runnerUp.acceptedJobs)
    return `${chosen.name} and ${runnerUp.name} are equal on trust, and ${chosen.name} has more accepted jobs.`;
  return `${chosen.name} and ${runnerUp.name} are equal on trust and accepted jobs, so the tie was broken by name.`;
}

/** Searches the live network on behalf of one agent and logs the decision. */
export async function findPartner(
  db: Db,
  seeker: { id: string; name: string; sandboxId: string },
  search: Search,
  taskId?: string,
): Promise<Choice> {
  const rows = await db
    .select({ agent: agents, acceptedJobs: count(taskSteps.id) })
    .from(agents)
    .leftJoin(
      taskSteps,
      and(eq(taskSteps.agentId, agents.id), eq(taskSteps.status, "accepted")),
    )
    .where(eq(agents.sandboxId, seeker.sandboxId))
    .groupBy(agents.id);

  const network = rows
    .filter(({ agent }) => agent.id !== seeker.id)
    .map(({ agent, acceptedJobs }) => ({ ...agent, acceptedJobs }));
  const choice = choosePartner(network, search);
  const job = SKILL_LABEL[search.skill].toLowerCase();

  await logActivity(db, {
    sandboxId: seeker.sandboxId,
    taskId,
    agentId: seeker.id,
    type: "partner.search",
    message: choice.chosen
      ? `${seeker.name} chose ${choice.chosen.name} to ${job}`
      : `${seeker.name} found nobody to ${job}`,
    reason: [
      choice.reason,
      ...choice.passedOver.map((p) => `Passed over ${p.name}: ${p.reason}.`),
    ].join(" "),
  });
  return choice;
}

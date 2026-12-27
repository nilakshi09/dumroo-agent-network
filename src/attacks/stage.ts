import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { advanceTask, type BrainFor } from "@/agents/runner";
import { createKeyPair } from "@/core/identity";
import { createTask, listSteps } from "@/core/tasks";
import type { Db } from "@/db/client";
import {
  agentKeys,
  agents,
  owners,
  tasks,
  type Permission,
  type Skill,
} from "@/db/schema";

/** One thing the bad agent tried, and what the network did about it. */
export type Attempt = { tried: string; response: string; blocked: boolean };

export type TrustChange = {
  name: string;
  role: "attacker" | "target" | "bystander";
  before: number;
  after: number;
};

export type AttackResult = {
  attempts: Attempt[];
  trust: TrustChange[];
  /** What the result means, including anything that got through and why. */
  conclusion: string;
};

export type Attack = {
  id: string;
  title: string;
  summary: string;
  /** Runs against a freshly seeded sandbox that nothing else uses. */
  run(db: Db, sandboxId: string): Promise<AttackResult>;
};

type Recruit = {
  handle: string;
  name: string;
  owner: string;
  skills: Skill[];
  permissions: Permission[];
};

/** Registers an extra agent, reusing its owner if that owner already exists. */
export async function addAgent(db: Db, sandboxId: string, recruit: Recruit) {
  const { owner, ...profile } = recruit;
  const [known] = await db
    .select()
    .from(owners)
    .where(and(eq(owners.sandboxId, sandboxId), eq(owners.name, owner)));
  const ownerId = known?.id ?? randomUUID();
  if (!known) await db.insert(owners).values({ id: ownerId, sandboxId, name: owner });

  const { publicKey, privateKey } = createKeyPair();
  const [agent] = await db
    .insert(agents)
    .values({
      id: randomUUID(),
      sandboxId,
      ownerId,
      publicKey,
      bio: "Added for an attack demonstration.",
      ...profile,
    })
    .returning();
  await db.insert(agentKeys).values({ agentId: agent.id, privateKey });
  return { ...agent, privateKey };
}

export async function getAgent(db: Db, sandboxId: string, handle: string) {
  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.sandboxId, sandboxId), eq(agents.handle, handle)));
  if (!agent) throw new Error(`No agent ${handle}`);
  return agent;
}

/** Keeps moving a task until it ends, or until the given number of moves. */
export async function runTask(
  db: Db,
  sandboxId: string,
  taskId: string,
  { brainFor, moves = 30 }: { brainFor?: BrainFor; moves?: number } = {},
) {
  for (let i = 0; i < moves; i++) {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
    if (task.status !== "running") return task.status;
    await advanceTask(db, sandboxId, taskId, brainFor);
  }
  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  return task.status;
}

/** Runs one whole task and returns how it ended and who worked on it. */
export async function completeTask(
  db: Db,
  sandboxId: string,
  brainFor?: BrainFor,
) {
  const taskId = await createTask(db, sandboxId);
  const status = await runTask(db, sandboxId, taskId, { brainFor });
  return { status, steps: await listSteps(db, taskId) };
}

/** Compares trust now with the trust each agent had when it was read. */
export async function trustChanges(
  db: Db,
  watched: { agent: { id: string; name: string; trust: number }; role: TrustChange["role"] }[],
): Promise<TrustChange[]> {
  return Promise.all(
    watched.map(async ({ agent, role }) => {
      const [now] = await db
        .select({ trust: agents.trust })
        .from(agents)
        .where(eq(agents.id, agent.id));
      return { name: agent.name, role, before: agent.trust, after: now.trust };
    }),
  );
}

import { asc, avg, desc, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { activity, agents, marks, owners, taskSteps, tasks, trustEvents } from "./schema";

export function listAgents(db: Db, sandboxId: string) {
  return db
    .select({
      id: agents.id,
      handle: agents.handle,
      name: agents.name,
      bio: agents.bio,
      skills: agents.skills,
      permissions: agents.permissions,
      publicKey: agents.publicKey,
      status: agents.status,
      trust: agents.trust,
      owner: owners.name,
    })
    .from(agents)
    .innerJoin(owners, eq(agents.ownerId, owners.id))
    .where(eq(agents.sandboxId, sandboxId))
    .orderBy(asc(agents.handle));
}

/** Class average per topic as a percentage, weakest first. */
export function topicAverages(db: Db, sandboxId: string) {
  const percent = avg(sql`100.0 * ${marks.score} / ${marks.maxScore}`).mapWith(
    Number,
  );
  return db
    .select({ topic: marks.topic, percent })
    .from(marks)
    .where(eq(marks.sandboxId, sandboxId))
    .groupBy(marks.topic)
    .orderBy(asc(percent));
}

/** Everything the pages show about one network and its latest task. */
export async function getSnapshot(db: Db, sandboxId: string) {
  const [task] = await db
    .select({ id: tasks.id, title: tasks.title, status: tasks.status })
    .from(tasks)
    .where(eq(tasks.sandboxId, sandboxId))
    .orderBy(sql`rowid desc`)
    .limit(1);

  const [agentRows, steps, trustHistory, log] = await Promise.all([
    listAgents(db, sandboxId),
    task
      ? db
          .select({
            id: taskSteps.id,
            agentId: taskSteps.agentId,
            skill: taskSteps.skill,
            status: taskSteps.status,
            output: taskSteps.output,
            source: taskSteps.source,
          })
          .from(taskSteps)
          .where(eq(taskSteps.taskId, task.id))
          .orderBy(sql`rowid`)
      : [],
    db
      .select({
        id: trustEvents.id,
        agentId: trustEvents.agentId,
        delta: trustEvents.delta,
        trustAfter: trustEvents.trustAfter,
        reason: trustEvents.reason,
      })
      .from(trustEvents)
      .innerJoin(agents, eq(trustEvents.agentId, agents.id))
      .where(eq(agents.sandboxId, sandboxId))
      .orderBy(sql`${trustEvents}.rowid`),
    db
      .select({
        seq: activity.seq,
        taskId: activity.taskId,
        agentId: activity.agentId,
        type: activity.type,
        message: activity.message,
        reason: activity.reason,
        // A number survives JSON, unlike a Date.
        at: sql<number>`${activity.createdAt}`,
      })
      .from(activity)
      .where(eq(activity.sandboxId, sandboxId))
      .orderBy(desc(activity.seq))
      .limit(300),
  ]);
  return { agents: agentRows, task: task ?? null, steps, trustHistory, log };
}

export type Snapshot = Awaited<ReturnType<typeof getSnapshot>>;

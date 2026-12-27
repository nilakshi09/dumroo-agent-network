import { asc, avg, eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { agents, marks, owners } from "./schema";

export function listAgents(db: Db, sandboxId: string) {
  return db
    .select({
      id: agents.id,
      handle: agents.handle,
      name: agents.name,
      bio: agents.bio,
      skills: agents.skills,
      permissions: agents.permissions,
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

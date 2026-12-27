import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createKeyPair } from "@/core/identity";
import type { Db } from "./client";
import { agentKeys, agents, marks, owners, sandboxes } from "./schema";
import { MAX_SCORE, SEED_AGENTS, SEED_MARKS, TOPICS } from "./seed-data";

/** Replaces one sandbox with a fresh network. Other sandboxes are untouched. */
export async function resetSandbox(db: Db, sandboxId: string) {
  const ownerIds = new Map(
    SEED_AGENTS.map((agent) => [agent.owner, randomUUID()] as const),
  );

  const agentRows = SEED_AGENTS.map(({ owner, ...profile }) => {
    const { publicKey, privateKey } = createKeyPair();
    const id = randomUUID();
    return {
      agent: { id, sandboxId, ownerId: ownerIds.get(owner)!, publicKey, ...profile },
      key: { agentId: id, privateKey },
    };
  });

  const markRows = Object.entries(SEED_MARKS).flatMap(([student, scores]) =>
    TOPICS.map((topic, i) => ({
      id: randomUUID(),
      sandboxId,
      student,
      topic,
      score: scores[i],
      maxScore: MAX_SCORE,
    })),
  );

  await db.transaction(async (tx) => {
    // Child rows go with the sandbox through ON DELETE CASCADE.
    await tx.delete(sandboxes).where(eq(sandboxes.id, sandboxId));
    await tx.insert(sandboxes).values({ id: sandboxId });
    await tx
      .insert(owners)
      .values([...ownerIds].map(([name, id]) => ({ id, sandboxId, name })));
    await tx.insert(agents).values(agentRows.map((r) => r.agent));
    await tx.insert(agentKeys).values(agentRows.map((r) => r.key));
    await tx.insert(marks).values(markRows);
  });
}

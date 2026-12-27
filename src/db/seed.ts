import { randomUUID } from "node:crypto";
import { and, eq, lt, ne } from "drizzle-orm";
import { createKeyPair } from "@/core/identity";
import type { Db, DbOrTx } from "./client";
import { LOCAL_SANDBOX } from "./sandbox";
import { agentKeys, agents, marks, owners, sandboxes } from "./schema";
import { MAX_SCORE, SEED_AGENTS, SEED_MARKS, TOPICS } from "./seed-data";

const KEEP_SANDBOX_MS = 14 * 24 * 60 * 60 * 1000;

/** Replaces one sandbox with a fresh network. Other sandboxes are untouched. */
export async function resetSandbox(db: Db, sandboxId: string) {
  await db.transaction(async (tx) => {
    // Child rows go with the sandbox through ON DELETE CASCADE.
    await tx.delete(sandboxes).where(eq(sandboxes.id, sandboxId));
    await tx.insert(sandboxes).values({ id: sandboxId });
    await fillSandbox(tx, sandboxId);
  });
}

/** Creates a visitor's network on their first visit, and only then. */
export async function ensureSandbox(db: Db, sandboxId: string) {
  const known = await db.$count(sandboxes, eq(sandboxes.id, sandboxId));
  if (known > 0) return;

  await db.transaction(async (tx) => {
    // Several first requests can arrive together. Only one gets the row back.
    const created = await tx
      .insert(sandboxes)
      .values({ id: sandboxId })
      .onConflictDoNothing()
      .returning();
    if (created.length === 0) return;
    await fillSandbox(tx, sandboxId);

    const cutoff = new Date(Date.now() - KEEP_SANDBOX_MS);
    await tx
      .delete(sandboxes)
      .where(
        and(lt(sandboxes.createdAt, cutoff), ne(sandboxes.id, LOCAL_SANDBOX)),
      );
  });
}

async function fillSandbox(tx: DbOrTx, sandboxId: string) {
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

  await tx
    .insert(owners)
    .values([...ownerIds].map(([name, id]) => ({ id, sandboxId, name })));
  await tx.insert(agents).values(agentRows.map((r) => r.agent));
  await tx.insert(agentKeys).values(agentRows.map((r) => r.key));
  await tx.insert(marks).values(markRows);
}

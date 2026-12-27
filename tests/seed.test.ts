import { expect, test } from "vitest";
import { agentKeys, agents, marks, owners } from "@/db/schema";
import { listAgents, topicAverages } from "@/db/queries";
import { ensureSandbox, resetSandbox } from "@/db/seed";
import { createTestDb } from "./helpers";

test("seeds five agents with distinct owners and keys", async () => {
  const db = await createTestDb();
  await resetSandbox(db, "a");

  const rows = await db.select().from(agents);
  expect(rows).toHaveLength(5);
  expect(new Set(rows.map((r) => r.ownerId)).size).toBe(5);
  expect(new Set(rows.map((r) => r.publicKey)).size).toBe(5);
  expect(rows.every((r) => r.trust === 50)).toBe(true);
});

test("resetting one sandbox replaces it and leaves others alone", async () => {
  const db = await createTestDb();
  await resetSandbox(db, "a");
  await resetSandbox(db, "b");
  const before = await listAgents(db, "b");

  await resetSandbox(db, "a");

  expect(await listAgents(db, "b")).toEqual(before);
  // No orphans left behind by the reset.
  expect(await db.$count(agents)).toBe(10);
  expect(await db.$count(agentKeys)).toBe(10);
  expect(await db.$count(owners)).toBe(10);
  expect(await db.$count(marks)).toBe(120);
});

test("ranks fractions and ratios as the weakest topics", async () => {
  const db = await createTestDb();
  await resetSandbox(db, "a");

  const averages = await topicAverages(db, "a");
  expect(averages.slice(0, 2).map((t) => t.topic)).toEqual([
    "Fractions",
    "Ratios",
  ]);
  // 95 marks out of 240.
  expect(averages[0].percent).toBeCloseTo(39.58, 1);
});

test("agent profiles never include a private key", async () => {
  const db = await createTestDb();
  await resetSandbox(db, "a");
  expect(JSON.stringify(await listAgents(db, "a"))).not.toContain("PRIVATE");
});

test("simultaneous first visits create one network and keep later changes", async () => {
  const db = await createTestDb();
  await Promise.all([1, 2, 3].map(() => ensureSandbox(db, "visitor")));
  expect(await db.$count(agents)).toBe(5);

  await db.update(agents).set({ trust: 80 });
  await ensureSandbox(db, "visitor");
  expect((await listAgents(db, "visitor")).every((a) => a.trust === 80)).toBe(true);
});

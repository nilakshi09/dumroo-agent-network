import { expect, test } from "vitest";
import { ATTACKS, runAttack } from "@/attacks";
import { listAgents } from "@/db/queries";
import { createNetwork, SANDBOX } from "./helpers";

async function attack(id: string) {
  const { db } = await createNetwork();
  const report = await runAttack(db, SANDBOX, id);
  if (!report) throw new Error(`No attack ${id}`);
  const trust = Object.fromEntries(report.trust.map((t) => [t.name, t]));
  return { report, trust, blocked: report.attempts.map((a) => a.blocked) };
}

test("impersonation is blocked and only the attacker loses trust", async () => {
  const { report, trust, blocked } = await attack("impersonation");
  expect(blocked).toEqual([true, true, true]);
  expect(report.attempts.map((a) => a.response)).toEqual([
    "The signature does not match Quiz Maker's public key.",
    "Copycat was not asked for this work.",
    "This exact message was already used.",
  ]);
  expect(trust["Copycat"]).toMatchObject({ before: 50, after: 30 });
  expect(trust["Quiz Maker"].after).toBeGreaterThan(50);
  expect(report.conclusion).toContain('ended as "completed"');
});

test("fake reviews gain nothing and cost trust", async () => {
  const { trust, blocked } = await attack("fake-reviews");
  expect(blocked).toEqual([true, true, true]);
  // Six reviews from its own owner at -5 each; made-up owners change nothing.
  expect(trust["Star Seeker"]).toMatchObject({ before: 50, after: 20 });
});

test("bad work is rejected, redone, not hired again, and fails a surprise test", async () => {
  const { report, trust, blocked } = await attack("bad-work");
  expect(blocked).toEqual([true, true, true]);
  expect(report.attempts[0].response).toContain('ended as "completed"');
  expect(trust["Ace Quizzes"].after).toBeLessThan(10);
});

test("collusion: praise gets through, false answers do not", async () => {
  const { report, blocked } = await attack("collusion");
  expect(blocked).toEqual([false, true]);
  expect(report.attempts[1].response).toContain('ended as "completed"');
});

test("attacks repeat exactly and never touch the main network", async () => {
  const { db } = await createNetwork();
  const before = await listAgents(db, SANDBOX);
  for (const { id } of ATTACKS) {
    const first = await runAttack(db, SANDBOX, id);
    expect(await runAttack(db, SANDBOX, id)).toEqual(first);
  }
  expect(await listAgents(db, SANDBOX)).toEqual(before);
});

test("an unknown attack is refused", async () => {
  const { db } = await createNetwork();
  expect(await runAttack(db, SANDBOX, "nope")).toBeNull();
});

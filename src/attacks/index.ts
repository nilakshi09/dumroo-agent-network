import type { Db } from "@/db/client";
import { resetSandbox } from "@/db/seed";
import { badWork } from "./bad-work";
import { collusion } from "./collusion";
import { fakeReviews } from "./fake-reviews";
import { impersonation } from "./impersonation";
import type { Attack, AttackResult } from "./stage";

export const ATTACKS: Attack[] = [
  impersonation,
  fakeReviews,
  badWork,
  collusion,
];

export type AttackReport = Pick<Attack, "id" | "title" | "summary"> &
  AttackResult;

/** Runs one attack on its own fresh copy of the network. */
export async function runAttack(
  db: Db,
  sandboxId: string,
  id: string,
): Promise<AttackReport | null> {
  const attack = ATTACKS.find((a) => a.id === id);
  if (!attack) return null;
  const arena = `${sandboxId}:attack:${id}`;
  await resetSandbox(db, arena);
  const { title, summary } = attack;
  return { id, title, summary, ...(await attack.run(db, arena)) };
}

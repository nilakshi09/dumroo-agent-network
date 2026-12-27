import type { DbOrTx } from "@/db/client";
import { activity } from "@/db/schema";

export type ActivityEntry = typeof activity.$inferInsert;

/** Writes one line to the log people read: what happened, and why. */
export async function logActivity(db: DbOrTx, entry: ActivityEntry) {
  await db.insert(activity).values(entry);
}

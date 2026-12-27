import { currentSandbox } from "@/app/sandbox";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { resetSandbox } from "@/db/seed";

/** Puts the visitor's own network back to how it started. */
export async function POST() {
  const db = getDb();
  const sandboxId = await currentSandbox();
  await resetSandbox(db, sandboxId);
  return Response.json(await getSnapshot(db, sandboxId));
}

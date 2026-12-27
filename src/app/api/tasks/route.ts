import { createTask } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { currentSandbox } from "@/app/sandbox";

/** Starts a new task. */
export async function POST() {
  const db = getDb();
  const sandboxId = await currentSandbox();
  await createTask(db, sandboxId);
  return Response.json(await getSnapshot(db, sandboxId), { status: 201 });
}

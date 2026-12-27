import { createTask } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

/** Starts a new task. */
export async function POST() {
  const db = getDb();
  await createTask(db, LOCAL_SANDBOX);
  return Response.json(await getSnapshot(db, LOCAL_SANDBOX), { status: 201 });
}

import { endTask } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { currentSandbox } from "@/app/sandbox";

/** A person stops the whole task. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  const sandboxId = await currentSandbox();
  await endTask(db, sandboxId, id, "stopped", "A person pressed Stop.");
  return Response.json(await getSnapshot(db, sandboxId));
}

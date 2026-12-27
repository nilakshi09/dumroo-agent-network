import { endTask } from "@/core/tasks";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

/** A person stops the whole task. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  await endTask(db, LOCAL_SANDBOX, id, "stopped", "A person pressed Stop.");
  return Response.json(await getSnapshot(db, LOCAL_SANDBOX));
}

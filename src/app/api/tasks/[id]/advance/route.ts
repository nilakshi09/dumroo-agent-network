import { advanceTask } from "@/agents/runner";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { currentSandbox } from "@/app/sandbox";

/** Lets the agents make one move. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  const sandboxId = await currentSandbox();
  await advanceTask(db, sandboxId, id);
  return Response.json(await getSnapshot(db, sandboxId));
}

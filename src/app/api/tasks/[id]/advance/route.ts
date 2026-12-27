import { advanceTask } from "@/agents/runner";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

/** Lets the agents make one move. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  await advanceTask(db, LOCAL_SANDBOX, id);
  return Response.json(await getSnapshot(db, LOCAL_SANDBOX));
}

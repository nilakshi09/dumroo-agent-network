import { chooseBrain } from "@/agents/choose-brain";
import { advanceTask } from "@/agents/runner";
import { surpriseSomeone } from "@/agents/surprise-test";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { currentSandbox } from "@/app/sandbox";

/** Room for one slow answer from the AI model. */
export const maxDuration = 60;

/** Lets the agents make one move. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  const sandboxId = await currentSandbox();
  const completed = await advanceTask(db, sandboxId, id, chooseBrain);
  if (completed) await surpriseSomeone(db, sandboxId, chooseBrain);
  return Response.json(await getSnapshot(db, sandboxId));
}

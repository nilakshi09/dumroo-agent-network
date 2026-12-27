import { chooseBrain } from "@/agents/choose-brain";
import { runSurpriseTest } from "@/agents/surprise-test";
import { currentSandbox } from "@/app/sandbox";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";

/** Room for one slow answer from the AI model. */
export const maxDuration = 60;

/** A person asks the network to give this agent a surprise test. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  const sandboxId = await currentSandbox();
  await runSurpriseTest(db, sandboxId, id, chooseBrain);
  return Response.json(await getSnapshot(db, sandboxId));
}

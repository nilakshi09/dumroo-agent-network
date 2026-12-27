import { runAttack } from "@/attacks";
import { getDb } from "@/db/client";
import { currentSandbox } from "@/app/sandbox";

/** An attack plays out several whole tasks, so allow it plenty of time. */
export const maxDuration = 60;

/** Runs one attack on a separate copy of the network and reports the result. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const sandboxId = await currentSandbox();
  const report = await runAttack(getDb(), sandboxId, id);
  if (!report) return Response.json({ error: "Unknown attack" }, { status: 404 });
  return Response.json(report);
}

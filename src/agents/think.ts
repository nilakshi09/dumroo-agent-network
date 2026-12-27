import { logActivity } from "@/core/activity";
import type { Db } from "@/db/client";
import { BrainUnavailable, type Brain } from "./brain";
import { demoBrain } from "./demo-brain";

/** Lets an agent do its work, falling back to fixed rules if the model is down. */
export async function think(
  db: Db,
  context: {
    sandboxId: string;
    taskId?: string;
    agent: { id: string; name: string };
  },
  brain: Brain,
  work: (brain: Brain) => Promise<unknown>,
): Promise<{ output: unknown; source: Brain["source"] }> {
  try {
    return { output: await work(brain), source: brain.source };
  } catch (error) {
    if (!(error instanceof BrainUnavailable)) throw error;
    await logActivity(db, {
      sandboxId: context.sandboxId,
      taskId: context.taskId,
      agentId: context.agent.id,
      type: "model.unavailable",
      message: `${context.agent.name} switched to fixed rules for this step`,
      reason: error.message,
    });
    return { output: await work(demoBrain), source: "demo" };
  }
}

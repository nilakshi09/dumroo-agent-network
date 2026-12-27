import { and, eq } from "drizzle-orm";
import type { Db, DbOrTx } from "@/db/client";
import { agents, taskSteps, tasks, trustEvents } from "@/db/schema";
import { logActivity } from "./activity";

/**
 * Checked work moves trust most, and losing trust is faster than earning it.
 * One bad job wipes out four good ones.
 */
export const TRUST_FOR_ACCEPTED_WORK = 5;
export const TRUST_FOR_REJECTED_WORK = -20;
/** For signing a message that tries to take over another agent's work. */
export const TRUST_FOR_TAKEOVER = -20;
/** For passing a surprise test, but only back up to where everyone starts. */
export const TRUST_FOR_PASSED_TEST = 2;
/** For praise an owner arranges for its own agent. Applied every time. */
export const TRUST_FOR_SELF_PRAISE = -5;

/** The most a single review can move trust, from the most trusted reviewer. */
export const MAX_REVIEW_EFFECT = 3;
/** Accepted jobs a reviewer needs before its reviews carry full weight. */
const JOBS_FOR_FULL_WEIGHT = 5;

const round = (n: number) => Math.round(n * 10) / 10;

export type ReviewFacts = {
  rating: number;
  sameAgent: boolean;
  sameOwner: boolean;
  taskCompleted: boolean;
  /** The reviewer's own work on this task was checked and accepted. */
  reviewerDidAcceptedWork: boolean;
  subjectWorkedOnTask: boolean;
  /** The reviewer's owner already had a review of this subject counted here. */
  ownerAlreadyReviewedHere: boolean;
  /** Counted reviews of this subject by the same owner, on any task. */
  earlierReviewsByOwner: number;
  reviewerTrust: number;
  reviewerAcceptedJobs: number;
};

export type ReviewVerdict = {
  /** Whether the rating itself was accepted. */
  counted: boolean;
  /** What happens to the reviewed agent's trust, including any penalty. */
  delta: number;
  reason: string;
};

/** Decides whether a review counts, and by how much. */
export function judgeReview(f: ReviewFacts): ReviewVerdict {
  const ignore = (reason: string, delta = 0) => ({
    counted: false,
    delta,
    reason,
  });
  // One owner controls both sides, so there is no doubt about who is cheating.
  const selfPraise = f.rating > 3 ? TRUST_FOR_SELF_PRAISE : 0;

  if (f.sameAgent) return ignore("An agent cannot review itself.", selfPraise);
  if (f.sameOwner)
    return ignore(
      "The reviewer and the reviewed agent have the same owner.",
      selfPraise,
    );
  if (!f.taskCompleted || !f.subjectWorkedOnTask || !f.reviewerDidAcceptedWork)
    return ignore("The two agents have not completed a verified task together.");
  if (f.ownerAlreadyReviewedHere)
    return ignore("This owner already reviewed this agent for this task.");

  const experience = Math.min(1, f.reviewerAcceptedJobs / JOBS_FOR_FULL_WEIGHT);
  // Repeat praise from the same owner is worth less each time.
  const novelty = 1 / (1 + f.earlierReviewsByOwner);
  const weight = (f.reviewerTrust / 100) * experience * novelty;
  const opinion = (f.rating - 3) / 2; // 1 star = -1, 3 stars = 0, 5 stars = +1

  return {
    counted: true,
    delta: round(opinion * MAX_REVIEW_EFFECT * weight),
    reason: `Counted at ${Math.round(weight * 100)}% weight, based on the reviewer's trust, accepted jobs and earlier reviews.`,
  };
}

/** Moves one agent's trust and records why. Trust always stays within 0-100. */
export async function changeTrust(
  db: DbOrTx,
  change: { agentId: string; taskId?: string; delta: number; reason: string },
) {
  const [before] = await db
    .select({ trust: agents.trust })
    .from(agents)
    .where(eq(agents.id, change.agentId));
  if (!before) throw new Error(`Unknown agent ${change.agentId}`);

  const trustAfter = round(
    Math.min(100, Math.max(0, before.trust + change.delta)),
  );
  await db
    .update(agents)
    .set({ trust: trustAfter })
    .where(eq(agents.id, change.agentId));
  await db.insert(trustEvents).values({
    id: crypto.randomUUID(),
    agentId: change.agentId,
    taskId: change.taskId,
    delta: round(trustAfter - before.trust),
    trustAfter,
    reason: change.reason,
  });
  return trustAfter;
}

/**
 * Accepts or rejects one finished piece of work, once. Returns the agent's new
 * trust, or null if this step was already settled.
 */
export async function settleStep(
  db: Db,
  stepId: string,
  accepted: boolean,
  reason: string,
): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [step] = await tx
      .update(taskSteps)
      .set({ status: accepted ? "accepted" : "rejected" })
      .where(and(eq(taskSteps.id, stepId), eq(taskSteps.status, "running")))
      .returning();
    if (!step) return null;

    const [context] = await tx
      .select({ name: agents.name, sandboxId: tasks.sandboxId })
      .from(agents)
      .innerJoin(tasks, eq(tasks.id, step.taskId))
      .where(eq(agents.id, step.agentId));

    const trust = await changeTrust(tx, {
      agentId: step.agentId,
      taskId: step.taskId,
      delta: accepted ? TRUST_FOR_ACCEPTED_WORK : TRUST_FOR_REJECTED_WORK,
      reason,
    });
    await logActivity(tx, {
      sandboxId: context.sandboxId,
      taskId: step.taskId,
      agentId: step.agentId,
      type: accepted ? "work.accepted" : "work.rejected",
      message: `${context.name}'s work was ${accepted ? "accepted" : "rejected"}. Trust is now ${trust}.`,
      reason,
    });
    return trust;
  });
}

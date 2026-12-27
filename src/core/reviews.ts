import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { agents, reviews, taskSteps, tasks } from "@/db/schema";
import { logActivity } from "./activity";
import { receive } from "./gateway";
import type { Envelope } from "./identity";
import { changeTrust, judgeReview, type ReviewVerdict } from "./trust";

export const reviewBody = z.object({
  subjectId: z.string(),
  taskId: z.string().nullable(),
  rating: z.number().int().min(1).max(5),
});
export type ReviewBody = z.infer<typeof reviewBody>;

export type ReviewResult =
  | ({ ok: true } & ReviewVerdict)
  | { ok: false; reason: string };

/**
 * Takes a signed review. Reviews that do not count are still stored with the
 * reason, so people can see attempts to cheat.
 */
export async function submitReview(
  db: Db,
  sandboxId: string,
  envelope: Envelope,
): Promise<ReviewResult> {
  const received = await receive(db, sandboxId, envelope);
  if (!received.ok) return received;
  const { agent: reviewer, message } = received;

  const body = reviewBody.safeParse(message.body);
  if (message.type !== "review.submit" || !body.success)
    return { ok: false, reason: "This is not a valid review." };
  const { subjectId, taskId, rating } = body.data;

  return db.transaction(async (tx) => {
    const [subject] = await tx
      .select()
      .from(agents)
      .where(and(eq(agents.id, subjectId), eq(agents.sandboxId, sandboxId)));
    if (!subject)
      return { ok: false, reason: "The reviewed agent does not exist." };

    const [task] = taskId
      ? await tx
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, taskId), eq(tasks.sandboxId, sandboxId)))
      : [];
    const steps = task
      ? await tx.select().from(taskSteps).where(eq(taskSteps.taskId, task.id))
      : [];
    const earlier = await tx
      .select({ taskId: reviews.taskId })
      .from(reviews)
      .innerJoin(agents, eq(reviews.reviewerId, agents.id))
      .where(
        and(
          eq(reviews.subjectId, subject.id),
          eq(reviews.counted, true),
          eq(agents.ownerId, reviewer.ownerId),
        ),
      );

    const verdict = judgeReview({
      rating,
      sameAgent: reviewer.id === subject.id,
      sameOwner: reviewer.ownerId === subject.ownerId,
      taskCompleted: task?.status === "completed",
      reviewerDidAcceptedWork: steps.some(
        (s) => s.agentId === reviewer.id && s.status === "accepted",
      ),
      subjectWorkedOnTask: steps.some((s) => s.agentId === subject.id),
      ownerAlreadyReviewedHere: earlier.some((r) => r.taskId === task?.id),
      earlierReviewsByOwner: earlier.length,
      reviewerTrust: reviewer.trust,
      reviewerAcceptedJobs: await tx.$count(
        taskSteps,
        and(
          eq(taskSteps.agentId, reviewer.id),
          eq(taskSteps.status, "accepted"),
        ),
      ),
    });

    await tx.insert(reviews).values({
      id: crypto.randomUUID(),
      sandboxId,
      taskId: task?.id,
      reviewerId: reviewer.id,
      subjectId: subject.id,
      rating,
      counted: verdict.counted,
      reason: verdict.reason,
    });
    if (verdict.delta !== 0) {
      await changeTrust(tx, {
        agentId: subject.id,
        taskId: task?.id,
        delta: verdict.delta,
        reason: verdict.counted
          ? `${rating}-star review from ${reviewer.name}`
          : `Penalty for praise from ${reviewer.name}. ${verdict.reason}`,
      });
    }
    await logActivity(tx, {
      sandboxId,
      taskId: task?.id,
      agentId: reviewer.id,
      type: verdict.counted ? "review.counted" : "review.ignored",
      message: `${reviewer.name} gave ${subject.name} ${rating} out of 5`,
      reason: verdict.reason,
    });
    return { ok: true, ...verdict };
  });
}

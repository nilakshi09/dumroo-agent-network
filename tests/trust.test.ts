import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { signAs } from "@/core/gateway";
import { submitReview } from "@/core/reviews";
import { judgeReview, settleStep, type ReviewFacts } from "@/core/trust";
import type { Db } from "@/db/client";
import { agents, reviews, trustEvents } from "@/db/schema";
import { addTask, createNetwork, SANDBOX } from "./helpers";

const honest: ReviewFacts = {
  rating: 5,
  sameAgent: false,
  sameOwner: false,
  taskCompleted: true,
  reviewerDidAcceptedWork: true,
  subjectWorkedOnTask: true,
  ownerAlreadyReviewedHere: false,
  earlierReviewsByOwner: 0,
  reviewerTrust: 100,
  reviewerAcceptedJobs: 5,
};

const trustOf = async (db: Db, id: string) =>
  (await db.select().from(agents).where(eq(agents.id, id)))[0].trust;

test("weighs a review by the reviewer's standing", () => {
  expect(judgeReview(honest).delta).toBe(3);
  expect(judgeReview({ ...honest, rating: 1 }).delta).toBe(-3);
  expect(judgeReview({ ...honest, rating: 3 }).delta).toBe(0);
  expect(judgeReview({ ...honest, reviewerTrust: 50 }).delta).toBe(1.5);
  expect(judgeReview({ ...honest, reviewerAcceptedJobs: 1 }).delta).toBe(0.6);
  expect(judgeReview({ ...honest, earlierReviewsByOwner: 2 }).delta).toBe(1);
});

test.each<[string, Partial<ReviewFacts>]>([
  ["an unfinished task", { taskCompleted: false }],
  ["a reviewer without accepted work", { reviewerDidAcceptedWork: false }],
  ["a task the subject was not on", { subjectWorkedOnTask: false }],
  ["an owner who already reviewed it", { ownerAlreadyReviewedHere: true }],
])("ignores a review from: %s", (_, over) => {
  expect(judgeReview({ ...honest, ...over })).toMatchObject({
    counted: false,
    delta: 0,
  });
});

test("an owner praising its own agent is penalised, not rewarded", () => {
  for (const cheat of [{ sameAgent: true }, { sameOwner: true }]) {
    expect(judgeReview({ ...honest, ...cheat })).toMatchObject({
      counted: false,
      delta: -5,
    });
    // Harsh words between an owner's own agents are ignored, not punished.
    expect(judgeReview({ ...honest, ...cheat, rating: 1 }).delta).toBe(0);
  }
});

test("rewards accepted work, punishes rejected work, and settles once", async () => {
  const { db, agent } = await createNetwork();
  const good = agent("quiz-maker").id;
  const bad = agent("quiz-maker-backup").id;
  const { stepIds } = await addTask(db, "running", [
    { agentId: good, status: "running" },
    { agentId: bad, status: "running" },
  ]);

  expect(await settleStep(db, stepIds[0], true, "Correct")).toBe(55);
  expect(await settleStep(db, stepIds[1], false, "Wrong answers")).toBe(30);
  expect(await settleStep(db, stepIds[0], true, "Again")).toBeNull();
  expect(await trustOf(db, good)).toBe(55);
});

test("keeps trust between 0 and 100 and records the real change", async () => {
  const { db, agent } = await createNetwork();
  const { id } = agent("quiz-maker");
  await db.update(agents).set({ trust: 8 }).where(eq(agents.id, id));
  const { stepIds } = await addTask(db, "running", [
    { agentId: id, status: "running" },
  ]);
  expect(await settleStep(db, stepIds[0], false, "Wrong")).toBe(0);
  expect(await db.select().from(trustEvents)).toMatchObject([
    { delta: -8, trustAfter: 0 },
  ]);
});

test("counts one honest review per task and ignores the repeat", async () => {
  const { db, agent } = await createNetwork();
  const reviewer = agent("analyst").id;
  const subjectId = agent("quiz-maker").id;
  const { taskId } = await addTask(db, "completed", [
    { agentId: reviewer, status: "accepted" },
    { agentId: subjectId, status: "accepted" },
  ]);
  const review = async () =>
    submitReview(
      db,
      SANDBOX,
      await signAs(db, reviewer, "review.submit", {
        subjectId,
        taskId,
        rating: 5,
      }),
    );

  // 3 points x 50% trust x 1 of 5 jobs.
  expect(await review()).toMatchObject({ counted: true, delta: 0.3 });
  expect(await review()).toMatchObject({ counted: false, delta: 0 });
  expect(await trustOf(db, subjectId)).toBe(50.3);
});

test("stores a review without shared work, but gives it no effect", async () => {
  const { db, agent } = await createNetwork();
  const subjectId = agent("quiz-maker").id;
  const envelope = await signAs(db, agent("analyst").id, "review.submit", {
    subjectId,
    taskId: null,
    rating: 5,
  });
  expect(await submitReview(db, SANDBOX, envelope)).toMatchObject({
    counted: false,
  });
  expect(await db.select().from(reviews)).toMatchObject([{ counted: false }]);
  expect(await trustOf(db, subjectId)).toBe(50);
});

import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import type { Brain } from "@/agents/brain";
import { demoBrain } from "@/agents/demo-brain";
import { advanceTask, type BrainFor } from "@/agents/runner";
import { signAs } from "@/core/gateway";
import {
  createTask,
  endTask,
  hire,
  listSteps,
  setAgentStatus,
  submitWork,
} from "@/core/tasks";
import { quizSchema } from "@/core/work";
import type { Db } from "@/db/client";
import { activity, agents, tasks } from "@/db/schema";
import { TOPICS } from "@/db/seed-data";
import { createNetwork, SANDBOX } from "./helpers";

const statusOf = async (db: Db, id: string) =>
  (await db.select().from(tasks).where(eq(tasks.id, id)))[0].status;

const trust = async (db: Db) =>
  Object.fromEntries(
    (await db.select().from(agents)).map((a) => [a.handle, a.trust]),
  );

async function run(db: Db, taskId: string, brainFor?: BrainFor, moves = 20) {
  for (let i = 0; i < moves; i++) {
    if ((await statusOf(db, taskId)) !== "running") return;
    await advanceTask(db, SANDBOX, taskId, brainFor);
  }
}

/** One agent misbehaves and the rest act normally. */
const oneBadAgent =
  (handle: string, bad: Partial<Brain>): BrainFor =>
  (agent) =>
    agent.handle === handle ? { ...demoBrain, ...bad } : demoBrain;

const wrongQuiz: Partial<Brain> = {
  async writeQuiz(topic, seed) {
    const quiz = await demoBrain.writeQuiz(topic, seed);
    return {
      ...quiz,
      questions: quiz.questions.map((q) => ({ ...q, answer: "999" })),
    };
  },
};

test("the demo quiz is valid for every topic", async () => {
  for (const topic of TOPICS)
    for (const seed of ["a", "b", "c"])
      quizSchema.parse(await demoBrain.writeQuiz(topic, seed));
});

test("three agents finish the task and earn trust", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId);

  expect(await statusOf(db, taskId)).toBe("completed");
  const steps = await listSteps(db, taskId);
  expect(steps.map((s) => [s.skill, s.status])).toEqual([
    ["analyse-marks", "accepted"],
    ["write-quiz", "accepted"],
    ["verify-quiz", "accepted"],
  ]);
  expect(steps[0].output).toEqual({ topic: "Fractions" });
  expect(await trust(db)).toEqual({
    analyst: 55,
    // 5 for the work, plus two small reviews.
    "quiz-maker": 55.6,
    verifier: 55.3,
    "quiz-maker-backup": 50,
    "verifier-backup": 50,
  });
});

test("a bad quiz is rejected and the backup finishes the task", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, oneBadAgent("quiz-maker", wrongQuiz));

  expect(await statusOf(db, taskId)).toBe("completed");
  const after = await trust(db);
  expect(after["quiz-maker"]).toBeLessThanOrEqual(30);
  expect(after["quiz-maker-backup"]).toBeGreaterThan(55);
  // Catching bad work is good work.
  expect(after.verifier).toBeGreaterThan(55);
});

test("a verifier that gets answers wrong cannot fail a good quiz", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  const lazy = oneBadAgent("verifier", {
    verifyQuiz: async (questions) => ({
      answers: questions.map(() => "1"),
      mismatched: [],
    }),
  });
  await run(db, taskId, lazy);

  expect(await statusOf(db, taskId)).toBe("completed");
  const after = await trust(db);
  expect(after.verifier).toBeLessThanOrEqual(30);
  expect(after["quiz-maker"]).toBeGreaterThan(55);
});

test("the task fails honestly when every quiz agent does bad work", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, () => ({ ...demoBrain, ...wrongQuiz }));
  expect(await statusOf(db, taskId)).toBe("failed");
});

test("unusable work is rejected straight away", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  const empty = oneBadAgent("quiz-maker", {
    writeQuiz: async (topic) => ({ topic, questions: [] }),
  });
  await run(db, taskId, empty, 3);
  expect((await trust(db))["quiz-maker"]).toBe(30);
});

test("a stopped task makes no more moves and nobody loses trust", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, undefined, 2);
  const before = await trust(db);

  expect(await endTask(db, SANDBOX, taskId, "stopped", "Test")).toBe(true);
  await run(db, taskId);

  expect(await statusOf(db, taskId)).toBe("stopped");
  expect((await listSteps(db, taskId)).at(-1)?.status).toBe("cancelled");
  expect(await trust(db)).toEqual(before);
});

test("work handed in after Stop is refused", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  const stopWhileWorking: BrainFor = () => ({
    ...demoBrain,
    analyse: async (averages) => {
      await endTask(db, SANDBOX, taskId, "stopped", "Test");
      return demoBrain.analyse(averages);
    },
  });
  await advanceTask(db, SANDBOX, taskId, stopWhileWorking);

  expect(await statusOf(db, taskId)).toBe("stopped");
  expect((await trust(db)).analyst).toBe(50);
});

test("stopping one agent mid-task hands its work to the backup", async () => {
  const { db, agent } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, undefined, 2); // analysed, then hired the Quiz Maker
  await setAgentStatus(db, SANDBOX, agent("quiz-maker").id, "stopped");
  await run(db, taskId);

  expect(await statusOf(db, taskId)).toBe("completed");
  const after = await trust(db);
  expect(after["quiz-maker"]).toBe(50);
  expect(after["quiz-maker-backup"]).toBeGreaterThan(55);
});

test("two simultaneous requests make only one move", async () => {
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await Promise.all([1, 2, 3].map(() => advanceTask(db, SANDBOX, taskId)));

  expect(
    await db.$count(
      activity,
      and(eq(activity.taskId, taskId), eq(activity.type, "work.submitted")),
    ),
  ).toBe(1);
});

test("only the assigned agent can hand in work, and only the team can hire", async () => {
  const { db, agent } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, undefined, 2);
  const quizStep = (await listSteps(db, taskId)).at(-1)!;
  const outsider = agent("quiz-maker-backup").id;

  const work = await signAs(db, outsider, "quiz.submit", {
    stepId: quizStep.id,
    output: await demoBrain.writeQuiz("Fractions", "x"),
  });
  expect(await submitWork(db, SANDBOX, work)).toMatchObject({ ok: false });

  const request = await signAs(db, outsider, "agent.hire", {
    taskId,
    skill: "verify-quiz",
  });
  expect(await hire(db, SANDBOX, request)).toMatchObject({ ok: false });
});

test("late work costs nothing, but signing someone else's work does", async () => {
  const { db, agent } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  await run(db, taskId, undefined, 2);
  const step = (await listSteps(db, taskId)).at(-1)!;
  const output = await demoBrain.writeQuiz("Fractions", "x");
  const handIn = async (id: string) =>
    submitWork(
      db,
      SANDBOX,
      await signAs(db, id, "quiz.submit", { stepId: step.id, output }),
    );

  await handIn(agent("quiz-maker-backup").id);
  await endTask(db, SANDBOX, taskId, "stopped", "Test");
  await handIn(agent("quiz-maker").id);

  const after = await trust(db);
  expect(after["quiz-maker-backup"]).toBe(30);
  expect(after["quiz-maker"]).toBe(50);
});

test("pressing Run twice starts one task", async () => {
  const { db } = await createNetwork();
  const first = await createTask(db, SANDBOX);
  expect(await createTask(db, SANDBOX)).toBe(first);
});

import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import type { Brain } from "@/agents/brain";
import { demoBrain } from "@/agents/demo-brain";
import { advanceTask } from "@/agents/runner";
import { runSurpriseTest } from "@/agents/surprise-test";
import { createTask, listSteps, setAgentStatus } from "@/core/tasks";
import type { Db } from "@/db/client";
import { agents } from "@/db/schema";
import { createNetwork, SANDBOX } from "./helpers";

const trustOf = async (db: Db, id: string) =>
  (await db.select().from(agents).where(eq(agents.id, id)))[0].trust;

const careless: Brain = {
  source: "demo",
  analyse: async (averages) => ({
    topic: averages.reduce((a, b) => (b.percent > a.percent ? b : a)).topic,
  }),
  writeQuiz: async (topic) => ({ topic, questions: [] }),
  verifyQuiz: async (questions) => ({
    answers: questions.map(() => "999"),
    mismatched: [],
  }),
};

test.each(["analyst", "quiz-maker", "verifier"])(
  "%s: an honest agent passes and a careless one is caught",
  async (handle) => {
    const { db, agent } = await createNetwork();
    const { id } = agent(handle);

    expect(
      await runSurpriseTest(db, SANDBOX, id, () => demoBrain),
    ).toMatchObject({ passed: true });
    // Passing cannot be used to farm trust.
    expect(await trustOf(db, id)).toBe(50);

    expect(await runSurpriseTest(db, SANDBOX, id, () => careless)).toMatchObject(
      { passed: false },
    );
    expect(await trustOf(db, id)).toBe(30);
  },
);

test("passing tests slowly restores lost trust, up to the starting level", async () => {
  const { db, agent } = await createNetwork();
  const { id } = agent("verifier");
  await db.update(agents).set({ trust: 47 }).where(eq(agents.id, id));
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await runSurpriseTest(db, SANDBOX, id, () => demoBrain);
    seen.push(await trustOf(db, id));
  }
  expect(seen).toEqual([49, 50, 50]);
});

test("a stopped agent is not tested", async () => {
  const { db, agent } = await createNetwork();
  const { id } = agent("verifier");
  await setAgentStatus(db, SANDBOX, id, "stopped");
  expect(await runSurpriseTest(db, SANDBOX, id, () => careless)).toBeNull();
  expect(await trustOf(db, id)).toBe(50);
});

test("a quiz with misleading wording is rewritten without blame", async () => {
  const { db, agent } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  let flagged = false;
  const picky: Brain = {
    ...demoBrain,
    async verifyQuiz(questions) {
      const verdict = await demoBrain.verifyQuiz(questions);
      if (flagged) return verdict;
      flagged = true;
      return { ...verdict, mismatched: [3] };
    },
  };
  for (let i = 0; i < 12; i++) await advanceTask(db, SANDBOX, taskId, () => picky);

  const quizzes = (await listSteps(db, taskId)).filter(
    (s) => s.skill === "write-quiz",
  );
  expect(quizzes.map((s) => s.status)).toEqual(["cancelled", "accepted"]);
  expect(await trustOf(db, agent("quiz-maker").id)).toBe(50);
});

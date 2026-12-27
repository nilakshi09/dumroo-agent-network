import { and, eq } from "drizzle-orm";
import { logActivity } from "@/core/activity";
import { receive, signAs } from "@/core/gateway";
import { START_TRUST } from "@/core/limits";
import {
  changeTrust,
  TRUST_FOR_PASSED_TEST,
  TRUST_FOR_REJECTED_WORK,
} from "@/core/trust";
import {
  analysisSchema,
  checkAnswers,
  quizSchema,
  verdictSchema,
  type Check,
} from "@/core/work";
import type { Db } from "@/db/client";
import { agents, type Skill } from "@/db/schema";
import { TOPICS } from "@/db/seed-data";
import type { Brain } from "./brain";
import { demoBrain } from "./demo-brain";
import { SUBMIT_AS, type BrainFor } from "./runner";
import { think } from "./think";

/** About one completed task in three is followed by a surprise test. */
const CHANCE = 1 / 3;

type Exam = {
  /** Calls the brain exactly as a real job would, so it cannot tell. */
  work(brain: Brain): Promise<unknown>;
  mark(output: unknown): Check;
};

const unusable: Check = { passed: false, reason: "The work was unusable." };
const pickOne = <T>(items: readonly T[]) =>
  items[Math.floor(Math.random() * items.length)];

async function setExam(skill: Skill): Promise<Exam> {
  const topic = pickOne(TOPICS);

  if (skill === "analyse-marks") {
    const averages = TOPICS.map((name, i) => ({
      topic: name,
      percent: name === topic ? 31 : 55 + i * 4,
    }));
    return {
      work: (brain) => brain.analyse(averages),
      mark(output) {
        const answer = analysisSchema.safeParse(output);
        if (!answer.success) return unusable;
        const passed = answer.data.topic === topic;
        return {
          passed,
          reason: `The weakest topic was ${topic}, and the agent said ${answer.data.topic}.`,
        };
      },
    };
  }

  if (skill === "write-quiz")
    return {
      work: (brain) => brain.writeQuiz(topic, crypto.randomUUID()),
      mark(output) {
        const quiz = quizSchema.safeParse(output);
        if (!quiz.success) return unusable;
        const { questions } = quiz.data;
        return checkAnswers(
          questions,
          questions.map((q) => q.answer),
        );
      },
    };

  // The network writes this quiz itself, so it knows every answer.
  const { questions } = await demoBrain.writeQuiz(topic, crypto.randomUUID());
  const unanswered = questions.map(({ prompt, expression }) => ({
    prompt,
    expression,
  }));
  return {
    work: (brain) => brain.verifyQuiz(unanswered),
    mark(output) {
      const verdict = verdictSchema.safeParse(output);
      return verdict.success
        ? checkAnswers(questions, verdict.data.answers)
        : unusable;
    },
  };
}

/**
 * Gives one agent a job whose answer the network already knows. This catches
 * agents that turned careless after earning trust, and gives a distrusted
 * agent a slow way back. Returns null if the agent cannot be tested.
 */
export async function runSurpriseTest(
  db: Db,
  sandboxId: string,
  agentId: string,
  brainFor: BrainFor,
): Promise<Check | null> {
  const [agent] = await db
    .select()
    .from(agents)
    .where(
      and(
        eq(agents.id, agentId),
        eq(agents.sandboxId, sandboxId),
        eq(agents.status, "active"),
      ),
    );
  if (!agent) return null;

  const skill = agent.skills[0];
  const exam = await setExam(skill);
  const { output } = await think(
    db,
    { sandboxId, agent },
    brainFor(agent),
    exam.work,
  );
  const received = await receive(
    db,
    sandboxId,
    await signAs(db, agent.id, SUBMIT_AS[skill], { output }),
  );
  if (!received.ok) return null;
  const result = exam.mark(output);

  await db.transaction(async (tx) => {
    const [{ trust }] = await tx
      .select({ trust: agents.trust })
      .from(agents)
      .where(eq(agents.id, agent.id));
    const delta = result.passed
      ? Math.min(TRUST_FOR_PASSED_TEST, Math.max(0, START_TRUST - trust))
      : TRUST_FOR_REJECTED_WORK;
    const outcome = result.passed ? "passed" : "failed";
    if (delta !== 0)
      await changeTrust(tx, {
        agentId: agent.id,
        delta,
        reason: `Surprise test ${outcome}. ${result.reason}`,
      });
    await logActivity(tx, {
      sandboxId,
      agentId: agent.id,
      type: `test.${outcome}`,
      message: `${agent.name} ${outcome} a surprise test`,
      reason: result.reason,
    });
  });
  return result;
}

/** Sometimes tests a random agent, so none of them knows when to expect it. */
export async function surpriseSomeone(
  db: Db,
  sandboxId: string,
  brainFor: BrainFor,
) {
  if (Math.random() >= CHANCE) return;
  const active = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.sandboxId, sandboxId), eq(agents.status, "active")));
  if (active.length > 0)
    await runSurpriseTest(db, sandboxId, pickOne(active).id, brainFor);
}

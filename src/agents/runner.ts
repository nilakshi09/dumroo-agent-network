import { eq } from "drizzle-orm";
import { receive, signAs } from "@/core/gateway";
import type { MessageType } from "@/core/permissions";
import { submitReview } from "@/core/reviews";
import {
  cancelStep,
  endTask,
  hire,
  listSteps,
  lockTask,
  submitWork,
  unlockTask,
  type Step,
} from "@/core/tasks";
import { analysisSchema, quizSchema } from "@/core/work";
import type { Db } from "@/db/client";
import { topicAverages } from "@/db/queries";
import { agents, type Skill } from "@/db/schema";
import type { Brain } from "./brain";
import { demoBrain } from "./demo-brain";

export type Move =
  | { kind: "work"; step: Step }
  | { kind: "hire"; by: Step; skill: Skill }
  | { kind: "finish" }
  | { kind: "give-up"; reason: string };

/** Works out what should happen next from the steps so far. */
export function nextMove(steps: Step[]): Move {
  const latest = (skill: Skill, ...statuses: Step["status"][]) =>
    steps.findLast((s) => s.skill === skill && statuses.includes(s.status));

  const analysis = latest("analyse-marks", "running", "accepted");
  if (!analysis)
    return { kind: "give-up", reason: "The marks could not be analysed." };
  if (analysis.status === "running") return { kind: "work", step: analysis };

  const quiz = latest("write-quiz", "running", "accepted");
  if (!quiz) return { kind: "hire", by: analysis, skill: "write-quiz" };
  if (quiz.status === "accepted") return { kind: "finish" };
  if (!quiz.output) return { kind: "work", step: quiz };

  const check = latest("verify-quiz", "running");
  if (check) return { kind: "work", step: check };
  return { kind: "hire", by: quiz, skill: "verify-quiz" };
}

const SUBMIT_AS: Record<Skill, MessageType> = {
  "analyse-marks": "analysis.submit",
  "write-quiz": "quiz.submit",
  "verify-quiz": "verdict.submit",
};

export type BrainFor = (agent: { id: string; handle: string }) => Brain;

/**
 * Moves a task forward by exactly one move, then returns. A person can stop the
 * task or any agent between moves.
 */
export async function advanceTask(
  db: Db,
  sandboxId: string,
  taskId: string,
  brainFor: BrainFor = () => demoBrain,
): Promise<void> {
  const task = await lockTask(db, sandboxId, taskId);
  if (!task) return;
  try {
    const steps = await listSteps(db, taskId);
    await makeMove(db, sandboxId, taskId, steps, nextMove(steps), brainFor);
  } finally {
    await unlockTask(db, taskId);
  }
}

async function makeMove(
  db: Db,
  sandboxId: string,
  taskId: string,
  steps: Step[],
  move: Move,
  brainFor: BrainFor,
) {
  if (move.kind === "give-up") {
    await endTask(db, sandboxId, taskId, "failed", move.reason);
    return;
  }

  if (move.kind === "finish") {
    const finished = await endTask(
      db,
      sandboxId,
      taskId,
      "completed",
      "Every piece of work was checked and accepted.",
    );
    if (finished) await exchangeReviews(db, sandboxId, taskId, steps);
    return;
  }

  const actingStep = move.kind === "work" ? move.step : move.by;
  const [agent] = await db
    .select()
    .from(agents)
    .where(eq(agents.id, actingStep.agentId));

  if (agent.status === "stopped") {
    if (actingStep.skill === "analyse-marks") {
      const reason = `A person stopped ${agent.name}, which leads this task.`;
      await endTask(db, sandboxId, taskId, "stopped", reason);
    } else {
      await cancelStep(db, sandboxId, actingStep, agent.name);
    }
    return;
  }

  if (move.kind === "hire") {
    const request = await signAs(db, agent.id, "agent.hire", {
      taskId,
      skill: move.skill,
    });
    const hired = await hire(db, sandboxId, request);
    if (!hired.ok) await endTask(db, sandboxId, taskId, "failed", hired.reason);
    return;
  }

  const output = await doWork(db, sandboxId, steps, move.step, brainFor(agent));
  const submission = await signAs(db, agent.id, SUBMIT_AS[move.step.skill], {
    stepId: move.step.id,
    output,
  });
  await submitWork(db, sandboxId, submission);
}

/** Gives the agent's brain only the input its step needs. */
async function doWork(
  db: Db,
  sandboxId: string,
  steps: Step[],
  step: Step,
  brain: Brain,
): Promise<unknown> {
  if (step.skill === "analyse-marks") {
    const request = await signAs(db, step.agentId, "marks.read", {});
    const allowed = await receive(db, sandboxId, request);
    if (!allowed.ok) return null;
    return brain.analyse(await topicAverages(db, sandboxId));
  }

  if (step.skill === "write-quiz") {
    const analysis = steps.find((s) => s.skill === "analyse-marks");
    const { topic } = analysisSchema.parse(analysis?.output);
    return brain.writeQuiz(topic, step.id);
  }

  const quizStep = steps.findLast(
    (s) => s.skill === "write-quiz" && s.status === "running",
  );
  const { questions } = quizSchema.parse(quizStep?.output);
  return brain.verifyQuiz(
    questions.map(({ prompt, expression }) => ({ prompt, expression })),
  );
}

/** Teammates rate each other on whether the work passed its checks. */
async function exchangeReviews(
  db: Db,
  sandboxId: string,
  taskId: string,
  steps: Step[],
) {
  const settled = (skill: Skill) =>
    steps.filter(
      (s) =>
        s.skill === skill &&
        (s.status === "accepted" || s.status === "rejected"),
    );
  const accepted = (skill: Skill) =>
    steps.findLast((s) => s.skill === skill && s.status === "accepted");

  const analyst = accepted("analyse-marks");
  const writer = accepted("write-quiz");
  const verifier = accepted("verify-quiz");

  const pairs = [
    ...settled("write-quiz").map((subject) => ({ by: analyst, subject })),
    ...settled("verify-quiz").map((subject) => ({ by: writer, subject })),
    { by: verifier, subject: writer },
  ];
  for (const { by, subject } of pairs) {
    if (!by || !subject) continue;
    const review = await signAs(db, by.agentId, "review.submit", {
      subjectId: subject.agentId,
      taskId,
      rating: subject.status === "accepted" ? 5 : 1,
    });
    await submitReview(db, sandboxId, review);
  }
}

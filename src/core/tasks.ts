import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { topicAverages } from "@/db/queries";
import { agents, SKILLS, taskSteps, tasks, type Skill } from "@/db/schema";
import { logActivity } from "./activity";
import { findPartner } from "./discovery";
import { receive } from "./gateway";
import type { Envelope } from "./identity";
import type { MessageType } from "./permissions";
import { changeTrust, settleStep, TRUST_FOR_TAKEOVER } from "./trust";
import {
  analysisSchema,
  checkAnswers,
  quizSchema,
  verdictSchema,
  type Quiz,
} from "./work";

export type Step = typeof taskSteps.$inferSelect;
export type Outcome = { ok: true } | { ok: false; reason: string };

const SUBMISSION: Record<Skill, { type: MessageType; schema: z.ZodType }> = {
  "analyse-marks": { type: "analysis.submit", schema: analysisSchema },
  "write-quiz": { type: "quiz.submit", schema: quizSchema },
  "verify-quiz": { type: "verdict.submit", schema: verdictSchema },
};

const LOCK_MS = 60_000;

/** All steps of a task, oldest first. */
export function listSteps(db: Db, taskId: string): Promise<Step[]> {
  return db
    .select()
    .from(taskSteps)
    .where(eq(taskSteps.taskId, taskId))
    .orderBy(sql`rowid`);
}

/**
 * A person starts a task by giving it to the agent that analyses marks. If one
 * is already running, that one is returned, so a double click starts one task.
 */
export async function createTask(db: Db, sandboxId: string): Promise<string> {
  const [lead] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.sandboxId, sandboxId), eq(agents.handle, "analyst")));
  if (!lead) throw new Error("This network has no Analyst.");

  const id = crypto.randomUUID();
  return db.transaction(async (tx) => {
    const [running] = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.sandboxId, sandboxId), eq(tasks.status, "running")));
    if (running) return running.id;

    await tx.insert(tasks).values({
      id,
      sandboxId,
      title: "Make a practice quiz for the class's weakest topic",
      status: "running",
    });
    await tx.insert(taskSteps).values({
      id: crypto.randomUUID(),
      taskId: id,
      agentId: lead.id,
      skill: "analyse-marks",
    });
    await logActivity(tx, {
      sandboxId,
      taskId: id,
      agentId: lead.id,
      type: "task.started",
      message: `A person gave the task to ${lead.name}`,
    });
    return id;
  });
}

/** Claims the right to move a running task. Returns null if someone else has it. */
export async function lockTask(db: Db, sandboxId: string, taskId: string) {
  const now = Date.now();
  const [task] = await db
    .update(tasks)
    .set({ lockedUntil: now + LOCK_MS })
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.sandboxId, sandboxId),
        eq(tasks.status, "running"),
        or(isNull(tasks.lockedUntil), lt(tasks.lockedUntil, now)),
      ),
    )
    .returning();
  return task ?? null;
}

export async function unlockTask(db: Db, taskId: string) {
  await db.update(tasks).set({ lockedUntil: null }).where(eq(tasks.id, taskId));
}

/** Ends a running task. Does nothing if it has already ended. */
export async function endTask(
  db: Db,
  sandboxId: string,
  taskId: string,
  status: "completed" | "failed" | "stopped",
  reason: string,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [ended] = await tx
      .update(tasks)
      .set({ status })
      .where(
        and(
          eq(tasks.id, taskId),
          eq(tasks.sandboxId, sandboxId),
          eq(tasks.status, "running"),
        ),
      )
      .returning();
    if (!ended) return false;

    // Work cut short is nobody's fault, so it does not touch trust.
    await tx
      .update(taskSteps)
      .set({ status: "cancelled" })
      .where(and(eq(taskSteps.taskId, taskId), eq(taskSteps.status, "running")));
    await logActivity(tx, {
      sandboxId,
      taskId,
      type: `task.${status}`,
      message: `The task ${status === "stopped" ? "was stopped" : status}`,
      reason,
    });
    return true;
  });
}

const hireSchema = z.object({ taskId: z.string(), skill: z.enum(SKILLS) });

/** An agent asks for a partner. The network finds one and assigns the work. */
export async function hire(
  db: Db,
  sandboxId: string,
  envelope: Envelope,
): Promise<Outcome> {
  const received = await receive(db, sandboxId, envelope);
  if (!received.ok) return received;
  const { agent: seeker, message } = received;

  const body = hireSchema.safeParse(message.body);
  if (message.type !== "agent.hire" || !body.success)
    return { ok: false, reason: "This is not a valid request for a partner." };
  const { taskId, skill } = body.data;

  const team = await db
    .select({ step: taskSteps, ownerId: agents.ownerId })
    .from(taskSteps)
    .innerJoin(agents, eq(taskSteps.agentId, agents.id))
    .innerJoin(tasks, eq(taskSteps.taskId, tasks.id))
    .where(
      and(
        eq(taskSteps.taskId, taskId),
        eq(tasks.sandboxId, sandboxId),
        eq(tasks.status, "running"),
      ),
    );
  const isActive = (s: Step) => s.status === "running" || s.status === "accepted";
  if (!team.some(({ step }) => step.agentId === seeker.id && isActive(step)))
    return { ok: false, reason: `${seeker.name} is not working on this task.` };
  if (team.some(({ step }) => step.skill === skill && step.status === "running"))
    return { ok: false, reason: "Someone is already doing this work." };

  // The new partner must be independent of everyone whose work is in play,
  // and of every agent that already failed.
  const involved = team.filter(
    ({ step }) =>
      step.status === "rejected" || (step.skill !== skill && isActive(step)),
  );
  const { chosen, reason } = await findPartner(
    db,
    seeker,
    {
      skill,
      avoidOwnerIds: involved.map((m) => m.ownerId),
      avoidAgentIds: team
        .filter(({ step }) => step.skill === skill && step.status !== "accepted")
        .map(({ step }) => step.agentId),
    },
    taskId,
  );
  if (!chosen) return { ok: false, reason };

  await db
    .insert(taskSteps)
    .values({ id: crypto.randomUUID(), taskId, agentId: chosen.id, skill });
  return { ok: true };
}

const submissionSchema = z.object({
  stepId: z.string(),
  output: z.unknown(),
  source: z.enum(["gemini", "demo"]).optional(),
});

/** Takes finished work, but only from the agent it was assigned to. */
export async function submitWork(
  db: Db,
  sandboxId: string,
  envelope: Envelope,
): Promise<Outcome> {
  const received = await receive(db, sandboxId, envelope);
  if (!received.ok) return received;
  const { agent, message } = received;

  const body = submissionSchema.safeParse(message.body);
  if (!body.success)
    return { ok: false, reason: "This is not a valid submission." };
  const { stepId, output, source } = body.data;

  const [assignment] = await db
    .select({ step: taskSteps })
    .from(taskSteps)
    .innerJoin(tasks, eq(taskSteps.taskId, tasks.id))
    .where(
      and(
        eq(taskSteps.id, stepId),
        eq(taskSteps.agentId, agent.id),
        eq(taskSteps.status, "running"),
        isNull(taskSteps.output),
        eq(tasks.sandboxId, sandboxId),
      ),
    );
  if (!assignment) await penaliseTakeover(db, sandboxId, agent, stepId);
  if (!assignment || SUBMISSION[assignment.step.skill].type !== message.type)
    return { ok: false, reason: `${agent.name} was not asked for this work.` };
  const { step } = assignment;

  const parsed = SUBMISSION[step.skill].schema.safeParse(output);
  if (!parsed.success) {
    const problem = parsed.error.issues[0];
    await settleStep(
      db,
      stepId,
      false,
      `The work was unusable: ${problem.path.join(".") || step.skill} ${problem.message}.`,
    );
    return { ok: true };
  }

  const [saved] = await db
    .update(taskSteps)
    .set({ output: parsed.data, source })
    .where(
      and(
        eq(taskSteps.id, stepId),
        eq(taskSteps.status, "running"),
        isNull(taskSteps.output),
      ),
    )
    .returning();
  if (!saved) return { ok: false, reason: "This work is no longer needed." };

  await logActivity(db, {
    sandboxId,
    taskId: step.taskId,
    agentId: agent.id,
    type: "work.submitted",
    message: `${agent.name} handed in its work`,
  });
  await checkWork(db, sandboxId, saved);
  return { ok: true };
}

/**
 * Handing in someone else's step under your own signature is proof of a
 * takeover attempt. Being late with your own step is not, and costs nothing.
 */
async function penaliseTakeover(
  db: Db,
  sandboxId: string,
  agent: { id: string; name: string },
  stepId: string,
) {
  const [target] = await db
    .select({ taskId: taskSteps.taskId, agentId: agents.id, name: agents.name })
    .from(taskSteps)
    .innerJoin(agents, eq(taskSteps.agentId, agents.id))
    .where(and(eq(taskSteps.id, stepId), eq(agents.sandboxId, sandboxId)));
  if (!target || target.agentId === agent.id) return;

  const reason = `${agent.name} signed work that was assigned to ${target.name}.`;
  await db.transaction(async (tx) => {
    const trust = await changeTrust(tx, {
      agentId: agent.id,
      taskId: target.taskId,
      delta: TRUST_FOR_TAKEOVER,
      reason,
    });
    await logActivity(tx, {
      sandboxId,
      taskId: target.taskId,
      agentId: agent.id,
      type: "agent.penalised",
      message: `${agent.name} was penalised. Trust is now ${trust}.`,
      reason,
    });
  });
}

/** The network checks work itself. No agent's word is taken on trust. */
async function checkWork(db: Db, sandboxId: string, step: Step) {
  if (step.skill === "analyse-marks") {
    const { topic } = analysisSchema.parse(step.output);
    const [weakest] = await topicAverages(db, sandboxId);
    const correct = topic === weakest.topic;
    await settleStep(
      db,
      step.id,
      correct,
      correct
        ? `${topic} has the lowest class average, ${Math.round(weakest.percent)}%.`
        : `The weakest topic is ${weakest.topic}, not ${topic}.`,
    );
  }

  // A quiz waits for its verifier, and both are settled together.
  if (step.skill === "verify-quiz") {
    const steps = await listSteps(db, step.taskId);
    const quizStep = steps.findLast(
      (s) => s.skill === "write-quiz" && s.status === "running",
    );
    if (!quizStep) return;
    const { questions }: Quiz = quizSchema.parse(quizStep.output);

    const { answers, mismatched } = verdictSchema.parse(step.output);
    const verifier = checkAnswers(questions, answers);
    await settleStep(db, step.id, verifier.passed, verifier.reason);
    // A verifier that cannot solve the quiz does not get to judge it.
    if (!verifier.passed) return;

    const quiz = checkAnswers(
      questions,
      questions.map((q) => q.answer),
    );
    if (quiz.passed && mismatched.length > 0) {
      // Only the verifier can judge wording, so its word is enough to have the
      // quiz rewritten, but not to cost the writer any trust.
      await cancelStep(
        db,
        sandboxId,
        quizStep,
        "The quiz was sent back to be rewritten by another agent",
        `The checker says the wording does not match the calculation in question ${mismatched.join(", ")}. The network cannot prove this, so no trust was lost.`,
      );
      return;
    }
    await settleStep(db, quizStep.id, quiz.passed, quiz.reason);
  }
}

/** Takes work back from an agent without blame, so its trust is unchanged. */
export async function cancelStep(
  db: Db,
  sandboxId: string,
  step: Step,
  message: string,
  reason: string,
) {
  const cancelled = await db
    .update(taskSteps)
    .set({ status: "cancelled" })
    .where(and(eq(taskSteps.id, step.id), eq(taskSteps.status, "running")))
    .returning();
  if (cancelled.length === 0) return;
  await logActivity(db, {
    sandboxId,
    taskId: step.taskId,
    agentId: step.agentId,
    type: "work.cancelled",
    message,
    reason,
  });
}

/** A person stops or resumes one agent. */
export async function setAgentStatus(
  db: Db,
  sandboxId: string,
  agentId: string,
  status: "active" | "stopped",
): Promise<boolean> {
  const other = status === "active" ? "stopped" : "active";
  const [agent] = await db
    .update(agents)
    .set({ status })
    .where(
      and(
        eq(agents.id, agentId),
        eq(agents.sandboxId, sandboxId),
        eq(agents.status, other),
      ),
    )
    .returning();
  if (!agent) return false;
  await logActivity(db, {
    sandboxId,
    agentId,
    type: `agent.${status}`,
    message: `A person ${status === "stopped" ? "stopped" : "resumed"} ${agent.name}`,
  });
  return true;
}

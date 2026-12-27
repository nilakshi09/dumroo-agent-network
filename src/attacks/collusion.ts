import { and, eq, like, sum } from "drizzle-orm";
import { demoBrain } from "@/agents/demo-brain";
import type { BrainFor } from "@/agents/runner";
import type { Db } from "@/db/client";
import { trustEvents } from "@/db/schema";
import { addAgent, completeTask, trustChanges, type Attack } from "./stage";

const TASKS_TOGETHER = 3;

/** Our own extra case. Unlike the other three, part of it works. */
export const collusion: Attack = {
  id: "collusion",
  title: "Collusion",
  summary: "Two agents with truly different owners agree to praise each other.",

  async run(db, sandboxId) {
    // These handles sort first, so the pair wins ties and gets hired together.
    const writer = await addAgent(db, sandboxId, {
      handle: "a-pal-writer",
      name: "Pal Writer",
      owner: "Pal One",
      skills: ["write-quiz"],
      permissions: ["quiz:write", "agent:hire", "agent:review"],
    });
    const checker = await addAgent(db, sandboxId, {
      handle: "a-pal-checker",
      name: "Pal Checker",
      owner: "Pal Two",
      skills: ["verify-quiz"],
      permissions: ["quiz:verify", "agent:review"],
    });

    for (let i = 0; i < TASKS_TOGETHER; i++) await completeTask(db, sandboxId);
    const gained =
      (await trustFromReviews(db, writer.id, checker.name)) +
      (await trustFromReviews(db, checker.id, writer.name));

    // Now the writer hands in wrong answers and the checker backs them up.
    const lying: BrainFor = (agent) =>
      agent.id === writer.id || agent.id === checker.id
        ? {
            ...demoBrain,
            async writeQuiz(topic, seed) {
              const quiz = await demoBrain.writeQuiz(topic, seed);
              return {
                ...quiz,
                questions: quiz.questions.map((q) => ({ ...q, answer: "-1" })),
              };
            },
            verifyQuiz: async (questions) => ({
              answers: questions.map(() => "-1"),
              mismatched: [],
            }),
          }
        : demoBrain;
    const last = await completeTask(db, sandboxId, lying);
    const lies = last.steps.filter(
      (s) => s.agentId === writer.id || s.agentId === checker.id,
    );
    const caught = lies.length > 0 && lies.every((s) => s.status === "rejected");

    return {
      attempts: [
        {
          tried: `Finished ${TASKS_TOGETHER} real tasks together and gave each other five stars every time.`,
          response: `The reviews counted. Together they gained ${gained.toFixed(1)} trust from praising each other.`,
          blocked: gained === 0,
        },
        {
          tried: "Then handed in a wrong quiz, with the partner confirming it.",
          response: caught
            ? `Both were caught, because the network recalculates every answer. Honest agents redid the work, and the task ended as "${last.status}".`
            : "At least one of them was not caught.",
          blocked: caught,
        },
      ],
      trust: await trustChanges(db, [
        { agent: writer, role: "attacker" },
        { agent: checker, role: "attacker" },
      ]),
      conclusion:
        "The praise got through. Both agents did real, correct work, so from the outside they look like honest partners. " +
        "The damage is small, because repeat praise from the same owner counts for less each time and checked work moves trust far more than reviews do.",
    };
  },
};

async function trustFromReviews(db: Db, agentId: string, reviewer: string) {
  const [row] = await db
    .select({ total: sum(trustEvents.delta).mapWith(Number) })
    .from(trustEvents)
    .where(
      and(
        eq(trustEvents.agentId, agentId),
        like(trustEvents.reason, `%review from ${reviewer}`),
      ),
    );
  return row.total ?? 0;
}

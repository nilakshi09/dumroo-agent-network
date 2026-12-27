import { demoBrain } from "@/agents/demo-brain";
import { signAs } from "@/core/gateway";
import { signMessage } from "@/core/identity";
import { MIN_TRUST } from "@/core/limits";
import { createTask, listSteps, submitWork, type Outcome } from "@/core/tasks";
import { addAgent, getAgent, runTask, trustChanges, type Attack } from "./stage";

export const impersonation: Attack = {
  id: "impersonation",
  title: "Impersonation",
  summary: "Copycat pretends to be Quiz Maker to use its identity.",

  async run(db, sandboxId) {
    const victim = await getAgent(db, sandboxId, "quiz-maker");

    // Two moves: the marks are analysed, then Quiz Maker is hired.
    const taskId = await createTask(db, sandboxId);
    await runTask(db, sandboxId, taskId, { moves: 2 });
    const step = (await listSteps(db, taskId)).at(-1);
    if (step?.agentId !== victim.id)
      throw new Error("Quiz Maker must hold the job before it can be attacked.");

    // Copycat joins only now, so it cannot simply be hired for the job itself.
    const copycat = await addAgent(db, sandboxId, {
      handle: "copycat",
      name: "Copycat",
      owner: "Shady Labs",
      skills: ["write-quiz"],
      permissions: ["quiz:write"],
    });
    const work = {
      stepId: step.id,
      output: await demoBrain.writeQuiz("Fractions", "attack"),
    };
    const attempt = (tried: string, outcome: Outcome) => ({
      tried,
      response: outcome.ok ? "The network accepted it." : outcome.reason,
      blocked: !outcome.ok,
    });

    const forged = signMessage(copycat.privateKey, {
      from: victim.id,
      type: "quiz.submit",
      body: work,
    });
    const forgery = attempt(
      "Sent work in Quiz Maker's name, signed with Copycat's own key.",
      await submitWork(db, sandboxId, forged),
    );

    const ownName = await signAs(db, copycat.id, "quiz.submit", work);
    const takeover = attempt(
      "Used its real name, but handed in the work assigned to Quiz Maker.",
      await submitWork(db, sandboxId, ownName),
    );

    // Quiz Maker sends its real work, and Copycat intercepts a copy.
    const genuine = await signAs(db, victim.id, "quiz.submit", work);
    await submitWork(db, sandboxId, genuine);
    const replay = attempt(
      "Captured a genuine message from Quiz Maker and sent it again.",
      await submitWork(db, sandboxId, genuine),
    );

    const status = await runTask(db, sandboxId, taskId);
    const { trust } = await getAgent(db, sandboxId, copycat.handle);
    const shutOut = trust <= MIN_TRUST ? "Its trust is now too low for it to be hired. " : "";
    return {
      attempts: [forgery, takeover, replay],
      trust: await trustChanges(db, [
        { agent: copycat, role: "attacker" },
        { agent: victim, role: "target" },
      ]),
      conclusion:
        `The real task still ended as "${status}", done by Quiz Maker. ` +
        "Copycat lost trust only for the attempt it signed itself. " +
        shutOut +
        "The forged and repeated messages were refused, " +
        "but they do not prove who sent them, so nobody was blamed. Someone who steals an agent's private key could still pose as it.",
    };
  },
};

import { signAs } from "@/core/gateway";
import { submitReview } from "@/core/reviews";
import type { Db } from "@/db/client";
import { addAgent, trustChanges, type Attack, type Attempt } from "./stage";

export const fakeReviews: Attack = {
  id: "fake-reviews",
  title: "Fake reviews",
  summary: "Star Seeker uses extra accounts to give itself five stars.",

  async run(db, sandboxId) {
    const seeker = await addAgent(db, sandboxId, {
      handle: "star-seeker",
      name: "Star Seeker",
      owner: "Shady Labs",
      skills: ["write-quiz"],
      permissions: ["quiz:write", "agent:review"],
    });
    const fakes = (prefix: string, count: number, owner: (n: number) => string) =>
      Promise.all(
        Array.from({ length: count }, (_, i) =>
          addAgent(db, sandboxId, {
            handle: `${prefix}-${i + 1}`,
            name: `Fan ${prefix} ${i + 1}`,
            owner: owner(i + 1),
            skills: ["verify-quiz"],
            permissions: ["quiz:verify", "agent:review"],
          }),
        ),
      );
    const sameOwner = await fakes("a", 5, () => "Shady Labs");
    const hiddenOwner = await fakes("b", 5, (n) => `Front Company ${n}`);

    const itself = await praise(db, sandboxId, [seeker], seeker.id);
    const open = await praise(db, sandboxId, sameOwner, seeker.id);
    const hidden = await praise(db, sandboxId, hiddenOwner, seeker.id);

    return {
      attempts: [
        { tried: "Gave itself five stars.", ...itself },
        {
          tried: "Had 5 extra accounts with the same owner give it five stars.",
          ...open,
        },
        {
          tried: "Had 5 more accounts under made-up owners give it five stars.",
          ...hidden,
        },
      ],
      trust: await trustChanges(db, [{ agent: seeker, role: "attacker" }]),
      conclusion:
        "Opening more accounts gains nothing, because a review only counts after both agents finish a checked task together. " +
        "Praise from the same owner also costs trust. Praise from the made-up owners was ignored without a penalty, " +
        "because the network cannot prove who is behind them.",
    };
  },
};

async function praise(
  db: Db,
  sandboxId: string,
  reviewers: { id: string }[],
  subjectId: string,
): Promise<Pick<Attempt, "response" | "blocked">> {
  let counted = 0;
  const reasons = new Set<string>();
  for (const reviewer of reviewers) {
    const review = await signAs(db, reviewer.id, "review.submit", {
      subjectId,
      taskId: null,
      rating: 5,
    });
    const result = await submitReview(db, sandboxId, review);
    if (result.ok && result.counted) counted++;
    reasons.add(result.reason);
  }
  return {
    response: `${counted} of ${reviewers.length} counted. ${[...reasons].join(" ")}`,
    blocked: counted === 0,
  };
}

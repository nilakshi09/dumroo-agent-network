import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { choosePartner, findPartner, type Candidate } from "@/core/discovery";
import { activity, agents } from "@/db/schema";
import { createNetwork } from "./helpers";

const quizAgent = (over: Partial<Candidate>): Candidate => ({
  id: "a",
  ownerId: "owner-a",
  handle: "a",
  name: "A",
  skills: ["write-quiz"],
  permissions: ["quiz:write"],
  status: "active",
  trust: 50,
  acceptedJobs: 0,
  ...over,
});
const B = { id: "b", ownerId: "owner-b", handle: "b", name: "B" };
const search = { skill: "write-quiz" as const, avoidOwnerIds: ["seeker"] };

test("prefers higher trust, then more accepted jobs", () => {
  expect(
    choosePartner([quizAgent({}), quizAgent({ ...B, trust: 60 })], search)
      .chosen?.id,
  ).toBe("b");
  expect(
    choosePartner([quizAgent({}), quizAgent({ ...B, acceptedJobs: 2 })], search)
      .chosen?.id,
  ).toBe("b");
});

test.each([
  ["wrong skill", { skills: ["verify-quiz" as const] }],
  ["missing permission", { permissions: [] }],
  ["stopped", { status: "stopped" as const }],
  ["same owner as the seeker", { ownerId: "seeker" }],
  ["trust at the limit", { trust: 30 }],
])("never picks an agent with: %s", (_, over) => {
  expect(choosePartner([quizAgent(over)], search).chosen).toBeNull();
});

test("skips an agent that already failed the work", () => {
  const network = [quizAgent({ trust: 90 }), quizAgent(B)];
  const choice = choosePartner(network, { ...search, avoidAgentIds: ["a"] });
  expect(choice.chosen?.id).toBe("b");
  expect(choice.passedOver).toEqual([
    { name: "A", reason: "already failed this piece of work" },
  ]);
});

test("finds a partner on the live network and logs why", async () => {
  const { db, agent } = await createNetwork();
  await db
    .update(agents)
    .set({ trust: 70 })
    .where(eq(agents.handle, "quiz-maker-backup"));

  const analyst = agent("analyst");
  const choice = await findPartner(db, analyst, {
    skill: "write-quiz",
    avoidOwnerIds: [analyst.ownerId],
  });

  expect(choice.chosen?.handle).toBe("quiz-maker-backup");
  const [entry] = await db.select().from(activity);
  expect(entry.message).toBe("Analyst chose Practice Builder to write the quiz");
  expect(entry.reason).toContain("70 against 50 for Quiz Maker");
});

import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { receive, signAs } from "@/core/gateway";
import { createKeyPair, signMessage } from "@/core/identity";
import { activity, agents } from "@/db/schema";
import { resetSandbox } from "@/db/seed";
import { createNetwork, SANDBOX } from "./helpers";

test("accepts a correctly signed message", async () => {
  const { db, agent } = await createNetwork();
  const envelope = await signAs(db, agent("analyst").id, "marks.read", {});
  expect(await receive(db, SANDBOX, envelope)).toMatchObject({
    ok: true,
    agent: { handle: "analyst" },
  });
});

test("refuses a message signed with someone else's key, and logs it", async () => {
  const { db, agent } = await createNetwork();
  const envelope = signMessage(createKeyPair().privateKey, {
    from: agent("analyst").id,
    type: "marks.read",
    body: {},
  });
  expect(await receive(db, SANDBOX, envelope)).toMatchObject({
    ok: false,
    code: "bad-signature",
  });
  expect(await db.select().from(activity)).toMatchObject([
    { type: "message.refused" },
  ]);
  // The agent being impersonated must not be punished.
  const [victim] = await db
    .select()
    .from(agents)
    .where(eq(agents.handle, "analyst"));
  expect(victim.trust).toBe(50);
});

test("refuses a signed message that was altered", async () => {
  const { db, agent } = await createNetwork();
  const envelope = await signAs(db, agent("analyst").id, "marks.read", { a: 1 });
  const altered = {
    ...envelope,
    payload: envelope.payload.replace('"a":1', '"a":2'),
  };
  expect(altered.payload).not.toBe(envelope.payload);
  expect(await receive(db, SANDBOX, altered)).toMatchObject({
    code: "bad-signature",
  });
});

test("accepts a message once, even when copies arrive together", async () => {
  const { db, agent } = await createNetwork();
  const envelope = await signAs(db, agent("analyst").id, "marks.read", {});
  const results = await Promise.all(
    [1, 2, 3].map(() => receive(db, SANDBOX, envelope)),
  );
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  expect(results.filter((r) => !r.ok && r.code === "replayed")).toHaveLength(2);
});

test("refuses an old message", async () => {
  const { db, agent } = await createNetwork();
  const envelope = await signAs(db, agent("analyst").id, "marks.read", {});
  const later = Date.now() + 61_000;
  expect(await receive(db, SANDBOX, envelope, later)).toMatchObject({
    code: "expired",
  });
});

test("refuses an action the agent is not allowed to take", async () => {
  const { db, agent } = await createNetwork();
  const envelope = await signAs(db, agent("verifier").id, "marks.read", {});
  expect(await receive(db, SANDBOX, envelope)).toMatchObject({
    code: "not-allowed",
  });
});

test("refuses a stopped agent", async () => {
  const { db, agent } = await createNetwork();
  const { id } = agent("analyst");
  await db.update(agents).set({ status: "stopped" }).where(eq(agents.id, id));
  const envelope = await signAs(db, id, "marks.read", {});
  expect(await receive(db, SANDBOX, envelope)).toMatchObject({
    code: "stopped",
  });
});

test("refuses unreadable messages and agents from another sandbox", async () => {
  const { db, agent } = await createNetwork();
  expect(
    await receive(db, SANDBOX, { payload: "not json", signature: "" }),
  ).toMatchObject({ code: "malformed" });

  await resetSandbox(db, "other");
  const envelope = await signAs(db, agent("analyst").id, "marks.read", {});
  expect(await receive(db, "other", envelope)).toMatchObject({
    code: "unknown-agent",
  });
});

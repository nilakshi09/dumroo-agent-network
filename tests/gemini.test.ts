import { afterEach, expect, test, vi } from "vitest";
import { BrainUnavailable } from "@/agents/brain";
import { demoBrain } from "@/agents/demo-brain";
import { createGeminiBrain } from "@/agents/gemini-brain";
import { advanceTask } from "@/agents/runner";
import { createTask, listSteps } from "@/core/tasks";
import { activity } from "@/db/schema";
import { createNetwork, SANDBOX } from "./helpers";

const brain = createGeminiBrain("test-key");
const reply = (output: unknown) =>
  Response.json({
    steps: [
      { type: "thought" },
      {
        type: "model_output",
        content: [{ type: "text", text: JSON.stringify(output) }],
      },
    ],
  });
const mockFetch = (respond: () => Response | Promise<Response>) => {
  const mock = vi.fn<typeof fetch>(async () => respond());
  vi.stubGlobal("fetch", mock);
  return mock;
};

afterEach(() => vi.unstubAllGlobals());

test("reads the model's answer and never sends the writer's answers", async () => {
  const { questions } = await demoBrain.writeQuiz("Ratios", "x");
  const verdict = { answers: ["1", "2", "3", "4", "5"], mismatched: [2] };
  const mock = mockFetch(() => reply(verdict));

  const unanswered = questions.map(({ prompt, expression }) => ({
    prompt,
    expression,
  }));
  expect(await brain.verifyQuiz(unanswered)).toEqual(verdict);
  const body = JSON.parse(mock.mock.calls[0][1]!.body as string);
  expect(body).toMatchObject({ model: "gemini-3.5-flash-lite", store: false });
  expect(body.input).not.toContain('"answer"');
});

test.each([
  ["limit reached", () => new Response("", { status: 429 })],
  ["server error", () => new Response("", { status: 500 })],
  ["no text", () => Response.json({ steps: [] })],
  ["no connection", () => Promise.reject(new Error("offline"))],
])("reports the model as unavailable: %s", async (_, respond) => {
  mockFetch(respond);
  await expect(brain.writeQuiz("Ratios", "x")).rejects.toThrow(BrainUnavailable);
});

test("tries once more when Gemini is busy, but not when the limit is reached", async () => {
  const quiz = { questions: [] };
  let calls = 0;
  mockFetch(() =>
    ++calls === 1 ? new Response("", { status: 503 }) : reply(quiz),
  );
  expect(await brain.writeQuiz("Ratios", "x")).toEqual({
    topic: "Ratios",
    ...quiz,
  });
  expect(calls).toBe(2);

  const limited = mockFetch(() => new Response("", { status: 429 }));
  await expect(brain.writeQuiz("Ratios", "x")).rejects.toThrow(BrainUnavailable);
  expect(limited).toHaveBeenCalledTimes(1);
});

test("falls back to fixed rules, says so, and still finishes", async () => {
  mockFetch(() => new Response("", { status: 429 }));
  const { db } = await createNetwork();
  const taskId = await createTask(db, SANDBOX);
  let completed = false;
  for (let i = 0; i < 10 && !completed; i++)
    completed = await advanceTask(db, SANDBOX, taskId, () => brain);

  expect(completed).toBe(true);
  const steps = await listSteps(db, taskId);
  expect(steps.map((s) => s.source)).toEqual(["demo", "demo", "demo"]);
  const log = await db.select().from(activity);
  expect(log.filter((e) => e.type === "model.unavailable")).toHaveLength(2);
});

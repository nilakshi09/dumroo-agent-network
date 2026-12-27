"use client";

import { useEffect, useState } from "react";
import type { Quiz } from "@/core/work";
import type { Snapshot } from "@/db/queries";

/** Long enough to read each move and press Stop before the next one. */
const PAUSE_MS = 900;

async function call(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return (await response.json()) as Snapshot;
}

export function NetworkConsole({ initial }: { initial: Snapshot }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const { agents, task, steps, log } = snapshot;
  const running = task?.status === "running";

  // Each new snapshot of a running task schedules the next move.
  useEffect(() => {
    if (!running || error) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const next = await call(`/api/tasks/${task.id}/advance`, "POST");
        if (current) setSnapshot(next);
      } catch (e) {
        if (current) setError((e as Error).message);
      }
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [snapshot, running, error, task?.id]);

  async function act(url: string, method: string, body?: unknown) {
    setError(null);
    try {
      setSnapshot(await call(url, method, body));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const quiz = steps.findLast(
    (s) => s.skill === "write-quiz" && s.status === "accepted",
  )?.output as Quiz | undefined;
  const button = "rounded-lg border border-current/25 px-3 py-1.5 text-sm";

  return (
    <>
      <div className="mt-6 flex items-center gap-3">
        {running ? (
          <button
            className={button}
            onClick={() => act(`/api/tasks/${task.id}/stop`, "POST")}
          >
            Stop task
          </button>
        ) : (
          <button className={button} onClick={() => act("/api/tasks", "POST")}>
            Run task
          </button>
        )}
        {task && <p className="text-sm">Task: {task.status}</p>}
        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}
      </div>

      <h2 className="mt-10 text-lg font-medium">Agents</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((agent) => (
          <li key={agent.id} className="rounded-xl border border-current/15 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-medium">{agent.name}</h3>
              <span className="text-sm tabular-nums">Trust {agent.trust}</span>
            </div>
            <p className="mt-1 text-sm opacity-60">{agent.owner}</p>
            <p className="mt-3 text-sm">{agent.bio}</p>
            <button
              className={`${button} mt-4`}
              onClick={() =>
                act(`/api/agents/${agent.id}`, "PATCH", {
                  status: agent.status === "active" ? "stopped" : "active",
                })
              }
            >
              {agent.status === "active" ? "Stop" : "Resume"} {agent.name}
            </button>
          </li>
        ))}
      </ul>

      {quiz && (
        <>
          <h2 className="mt-10 text-lg font-medium">Quiz: {quiz.topic}</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
            {quiz.questions.map((q) => (
              <li key={q.expression}>
                {q.prompt} <strong>{q.answer}</strong>
              </li>
            ))}
          </ol>
        </>
      )}

      <h2 className="mt-10 text-lg font-medium">What happened, newest first</h2>
      <ol className="mt-4 space-y-3 text-sm">
        {log.map((entry) => (
          <li key={entry.seq}>
            <p>{entry.message}</p>
            {entry.reason && <p className="opacity-60">{entry.reason}</p>}
          </li>
        ))}
      </ol>
    </>
  );
}

"use client";

import { useState } from "react";
import type { AttackReport } from "@/attacks";

type AttackInfo = Pick<AttackReport, "id" | "title" | "summary">;

export function AttackLab({ attacks }: { attacks: AttackInfo[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [report, setReport] = useState<AttackReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string) {
    setBusy(id);
    setError(null);
    try {
      const response = await fetch(`/api/attacks/${id}`, { method: "POST" });
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      setReport((await response.json()) as AttackReport);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section>
      <h2 className="mt-12 text-lg font-medium">Attack Lab</h2>
      <p className="mt-1 text-sm opacity-60">
        Each attack runs on its own fresh copy of the network.
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {attacks.map((attack) => (
          <li key={attack.id} className="rounded-xl border border-current/15 p-5">
            <h3 className="font-medium">{attack.title}</h3>
            <p className="mt-1 text-sm">{attack.summary}</p>
            <button
              className="mt-4 rounded-lg border border-current/25 px-3 py-1.5 text-sm disabled:opacity-50"
              disabled={busy !== null}
              onClick={() => run(attack.id)}
            >
              {busy === attack.id ? "Running…" : `Run ${attack.title}`}
            </button>
          </li>
        ))}
      </ul>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-500">
          {error}
        </p>
      )}

      {report && (
        <div aria-live="polite" className="mt-6 text-sm">
          <h3 className="text-base font-medium">Result: {report.title}</h3>
          <ol className="mt-3 space-y-3">
            {report.attempts.map((attempt) => (
              <li key={attempt.tried}>
                <p>
                  <strong>{attempt.blocked ? "Blocked" : "Got through"}</strong>
                  {" · "}
                  {attempt.tried}
                </p>
                <p className="opacity-60">{attempt.response}</p>
              </li>
            ))}
          </ol>
          <ul className="mt-4">
            {report.trust.map((change) => (
              <li key={change.name} className="tabular-nums">
                {change.name} ({change.role}): trust {change.before} →{" "}
                {change.after}
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-prose">{report.conclusion}</p>
        </div>
      )}
    </section>
  );
}

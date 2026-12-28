"use client";

import { useState } from "react";
import type { AttackReport } from "@/attacks";
import { Button, PageTitle, Panel, Status } from "./ui";

type AttackInfo = Pick<AttackReport, "id" | "title" | "summary">;

export function AttackLab({ attacks }: { attacks: AttackInfo[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, AttackReport>>({});
  const [error, setError] = useState<string | null>(null);

  async function run(ids: string[]) {
    setError(null);
    try {
      for (const id of ids) {
        setBusy(id);
        const response = await fetch(`/api/attacks/${id}`, { method: "POST" });
        if (!response.ok) throw new Error();
        const report = (await response.json()) as AttackReport;
        setReports((previous) => ({ ...previous, [id]: report }));
      }
    } catch {
      setError("The attack could not run. Check that the network is running.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <PageTitle title="Attack Lab">
          Send bad agents at the network and see what it does. Each attack runs
          on its own fresh copy with fixed rules, so results are the same every time
          and your network is not affected.
        </PageTitle>
        <Button
          variant="primary"
          disabled={busy !== null}
          onClick={() => run(attacks.map((a) => a.id))}
        >
          Run all attacks
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-6">
          <Status tone="bad">{error}</Status>
        </p>
      )}

      <div className="mt-10 space-y-5">
        {attacks.map((attack) => {
          const report = reports[attack.id];
          return (
            <Panel
              key={attack.id}
              className="card-hover"
              aria-labelledby={`${attack.id}-title`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id={`${attack.id}-title`} className="text-xl font-semibold">
                    {attack.title}
                  </h2>
                  <p className="mt-1 text-muted">{attack.summary}</p>
                </div>
                <Button
                  disabled={busy !== null}
                  onClick={() => run([attack.id])}
                  aria-label={`${report ? "Run again" : "Run"}: ${attack.title}`}
                >
                  {busy === attack.id
                    ? "Running…"
                    : report
                      ? "Run again"
                      : "Run attack"}
                </Button>
              </div>
              <div aria-live="polite">{report && <Report report={report} />}</div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Report({ report }: { report: AttackReport }) {
  return (
    <div className="mt-5 grid gap-x-10 gap-y-6 border-t border-line pt-5 lg:grid-cols-[3fr_2fr]">
      <ol className="space-y-1">
        {report.attempts.map(({ tried, response, blocked }) => (
          <li key={tried} className="row-hover rounded-lg py-2">
            <Status tone={blocked ? "good" : "bad"}>
              {blocked ? "Blocked" : "Got through"}
            </Status>
            <p className="mt-1 font-medium">{tried}</p>
            <p className="mt-1 text-sm text-muted">{response}</p>
          </li>
        ))}
      </ol>
      <div>
        <h3 className="font-semibold">Trust, before and after</h3>
        <ul className="mt-3 space-y-3">
          {report.trust.map(({ name, role, before, after }) => (
            <li key={name}>
              <div className="flex items-baseline justify-between gap-3">
                <span>
                  {name} <span className="text-sm text-muted">({role})</span>
                </span>
                <span className="font-medium tabular-nums">
                  {before} → {after}
                </span>
              </div>
              <div className="relative mt-1.5 h-1.5 rounded-full bg-raised">
                <div
                  className={`h-full rounded-full ${after < before ? "bg-bad" : "bg-good"}`}
                  style={{ width: `${after}%` }}
                />
                <div
                  className="absolute -top-1 h-3.5 w-0.5 bg-ink"
                  style={{ left: `${before}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          The bar is trust now. The line marks where it was before.
        </p>
        <p className="mt-5 text-sm">{report.conclusion}</p>
      </div>
    </div>
  );
}

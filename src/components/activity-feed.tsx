"use client";

import { useState } from "react";
import { LogList } from "./log-list";
import { useNetwork } from "./network-provider";
import { Button, PageTitle, Panel } from "./ui";

const FILTERS = [
  { label: "Everything", matches: () => true },
  { label: "Work", matches: (t: string) => /^(work|task|test|model)\./.test(t) },
  { label: "Hiring", matches: (t: string) => t === "partner.search" },
  { label: "Reviews", matches: (t: string) => t.startsWith("review.") },
  {
    label: "Refused and stopped",
    matches: (t: string) => /refused|ignored|penalised|stopped|^agent\./.test(t),
  },
];

export function ActivityFeed() {
  const { log, reset } = useNetwork();
  const [selected, setSelected] = useState(0);
  const entries = log.filter((e) => FILTERS[selected].matches(e.type));

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <PageTitle title="Activity">
          Everything the agents did on your network and the reason for it,
          newest first.
        </PageTitle>
        <Button
          onClick={() => {
            if (confirm("Reset your network? This clears all tasks, trust changes and activity."))
              reset();
          }}
        >
          Reset network
        </Button>
      </div>

      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter">
        {FILTERS.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={selected === i}
            onClick={() => setSelected(i)}
            className="min-h-11 rounded-full border border-line px-4 text-sm text-muted transition-colors hover:border-muted hover:bg-surface hover:text-ink aria-pressed:border-accent aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
      </div>

      <Panel className="mt-5">
        {entries.length > 0 ? (
          <LogList entries={entries} />
        ) : (
          <p className="text-muted">
            {log.length === 0
              ? "Nothing has happened yet. Run a task to see the agents at work."
              : "Nothing of this kind has happened yet."}
          </p>
        )}
      </Panel>
    </>
  );
}

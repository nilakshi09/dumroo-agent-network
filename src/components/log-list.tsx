"use client";

import { useSyncExternalStore } from "react";
import type { Snapshot } from "@/db/queries";

export type LogEntry = Snapshot["log"][number];

const toneOf = (type: string) => {
  if (/accepted|completed|counted|passed/.test(type)) return "bg-good";
  if (/refused|rejected|failed|penalised|stopped|ignored/.test(type))
    return "bg-bad";
  return "bg-muted";
};

const never = () => () => {};

/** Shown in the reader's own time zone, which the server cannot know. */
function Clock({ at }: { at: number }) {
  const text = useSyncExternalStore(
    never,
    () => new Date(at).toLocaleTimeString([], { timeStyle: "medium" }),
    () => "",
  );
  return (
    <time
      dateTime={new Date(at).toISOString()}
      className="text-xs text-muted tabular-nums"
    >
      {text}
    </time>
  );
}

export function LogList({ entries }: { entries: LogEntry[] }) {
  return (
    <ol className="space-y-1">
      {entries.map((entry) => (
        <li key={entry.seq} className="row-hover grid grid-cols-[auto_1fr] gap-x-3 rounded-lg py-2">
          <span
            aria-hidden
            className={`mt-2 size-2 rounded-full ${toneOf(entry.type)}`}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className="font-medium">{entry.message}</p>
              <Clock at={entry.at} />
            </div>
            {entry.reason && (
              <p className="mt-1 max-w-prose text-sm text-muted">
                {entry.reason}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

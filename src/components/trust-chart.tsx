"use client";

import { useState } from "react";
import { MIN_TRUST, START_TRUST } from "@/core/limits";
import type { Snapshot } from "@/db/queries";

/** Trust after each change, on a fixed 0-100 scale. The list below it is the table view. */
export function TrustChart({ history }: { history: Snapshot["trustHistory"] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const points = [
    { trust: START_TRUST, reason: "Starting trust" },
    ...history.map((e) => ({ trust: e.trustAfter, reason: e.reason })),
  ];
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (trust: number) => 100 - trust;
  const path = points
    .map((p, i) => (i === 0 ? `M0 ${y(p.trust)}` : `H${x(i)}V${y(p.trust)}`))
    .join("");
  const shown = hovered === null ? null : points[hovered];

  return (
    <figure className="mt-6">
      <div className="grid grid-cols-[auto_1fr] gap-x-3">
        <div className="relative w-6 text-xs text-muted tabular-nums" aria-hidden>
          {[100, 50, 0].map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${y(tick)}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
        <div className="relative mr-2 h-44">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={`Trust went from ${START_TRUST} to ${points.at(-1)!.trust} over ${history.length} changes`}
          >
            {[0, 50, 100].map((tick) => (
              <path
                key={tick}
                d={`M0 ${y(tick)}H100`}
                className="stroke-line"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d={`M0 ${y(MIN_TRUST)}H100`}
              className="stroke-bad [stroke-dasharray:3_4]"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={path}
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
              className="stroke-accent"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="absolute left-0 translate-y-1 text-xs text-muted"
            style={{ top: `${y(MIN_TRUST)}%` }}
          >
            Not hired at {MIN_TRUST} or below
          </span>
          {points.map((point, i) => (
            <span
              key={i}
              onPointerEnter={() => setHovered(i)}
              onPointerLeave={() => setHovered(null)}
              className="absolute grid size-6 -translate-1/2 place-items-center"
              style={{ left: `${x(i)}%`, top: `${y(point.trust)}%` }}
            >
              <span className="size-2 rounded-full bg-accent ring-2 ring-surface" />
            </span>
          ))}
          {shown && hovered !== null && (
            <div
              className={`pointer-events-none absolute z-10 w-52 rounded-lg border border-line bg-raised p-3 text-sm ${x(hovered) > 50 ? "-translate-x-full" : ""}`}
              style={{ left: `${x(hovered)}%`, top: `${y(shown.trust) + 8}%` }}
            >
              <p className="font-medium tabular-nums">Trust {shown.trust}</p>
              <p className="text-muted">{shown.reason}</p>
            </div>
          )}
        </div>
      </div>
      <figcaption className="mt-2 text-right text-xs text-muted">
        Each point is one change, oldest first
      </figcaption>
    </figure>
  );
}

"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import type { Skill } from "@/db/schema";
import { useNetwork } from "./network-provider";
import { TrustRing } from "./trust-ring";
import { Status, type Tone } from "./ui";

type Point = { x: number; y: number };
const COLUMNS: Skill[] = ["analyse-marks", "write-quiz", "verify-quiz"];
const HIRED_BY: Partial<Record<Skill, Skill>> = {
  "write-quiz": "analyse-marks",
  "verify-quiz": "write-quiz",
};
const LINE_STYLE = {
  possible: "stroke-line",
  running: "stroke-accent handoff",
  accepted: "stroke-accent",
  rejected: "stroke-bad [stroke-dasharray:2_4]",
  cancelled: "stroke-muted [stroke-dasharray:2_4]",
};

/**
 * Agents in the order work reaches them: left to right on wide screens, top to
 * bottom on phones. Lines show who hired whom for the latest task. Pointing at
 * an agent brings out everyone it could work with.
 */
export function NetworkGraph() {
  const { agents, steps, task } = useNetwork();
  const [pointedAt, setPointedAt] = useState<string | null>(null);

  // Position along the flow (0-100) and across it.
  const place = new Map<string, { along: number; across: number }>();
  COLUMNS.forEach((skill, column) => {
    const group = agents.filter((a) => a.skills.includes(skill));
    group.forEach((agent, i) =>
      place.set(agent.id, {
        along: [15, 50, 85][column],
        across: ((i + 0.5) / group.length) * 100,
      }),
    );
  });
  const wide = (id: string): Point => {
    const { along, across } = place.get(id)!;
    return { x: along, y: across };
  };
  const tall = (id: string): Point => {
    const { along, across } = place.get(id)!;
    return { x: across, y: along };
  };

  // Everyone who could hire anyone, drawn faintly behind the real choices.
  const possible = agents.flatMap((from) =>
    agents
      .filter((to) => to.skills.some((s) => from.skills.includes(HIRED_BY[s]!)))
      .map((to) => ({
        id: `${from.id}-${to.id}`,
        from: from.id,
        to: to.id,
        status: "possible" as const,
      })),
  );
  const hired = steps.flatMap((step, i) => {
    const hirer = steps.findLast(
      (s, j) => j < i && s.skill === HIRED_BY[step.skill],
    );
    return hirer
      ? [{ id: step.id, from: hirer.agentId, to: step.agentId, status: step.status }]
      : [];
  });

  function state(id: string, stopped: boolean): { tone: Tone; text: string } {
    if (stopped) return { tone: "bad", text: "Stopped" };
    const step = steps.findLast((s) => s.agentId === id);
    if (!step || !task) return { tone: "neutral", text: "Available" };
    if (step.status === "running")
      return step.output
        ? { tone: "active", text: "Being checked" }
        : { tone: "active", text: "Working" };
    if (step.status === "accepted")
      return { tone: "good", text: "Work accepted" };
    if (step.status === "rejected")
      return { tone: "bad", text: "Work rejected" };
    return { tone: "neutral", text: "Work cancelled" };
  }

  const drawing = (point: (id: string) => Point, className: string) => (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`absolute inset-0 size-full ${className}`}
      aria-hidden
    >
      {[...possible, ...hired].map(({ id, from, to, status }) => {
        const [a, b] = [point(from), point(to)];
        return (
          <line
            key={id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            className={`transition-[stroke] duration-200 ${status === "possible" && (from === pointedAt || to === pointedAt) ? "stroke-muted" : LINE_STYLE[status]}`}
          />
        );
      })}
    </svg>
  );

  return (
    <div className="relative h-[30rem] md:h-80">
      {drawing(tall, "md:hidden")}
      {drawing(wide, "hidden md:block")}
      <ul aria-label="Agents on the network">
        {agents.map((agent) => {
          const { tone, text } = state(agent.id, agent.status === "stopped");
          const [w, t] = [wide(agent.id), tall(agent.id)];
          return (
            <li
              key={agent.id}
              style={
                {
                  "--wx": `${w.x}%`,
                  "--wy": `${w.y}%`,
                  "--tx": `${t.x}%`,
                  "--ty": `${t.y}%`,
                } as CSSProperties
              }
              className="absolute top-(--ty) left-(--tx) w-[9.75rem] -translate-1/2 md:top-(--wy) md:left-(--wx) md:w-60"
            >
              <Link
                href={`/agents/${agent.handle}`}
                onPointerEnter={() => setPointedAt(agent.id)}
                onPointerLeave={() => setPointedAt(null)}
                onFocus={() => setPointedAt(agent.id)}
                onBlur={() => setPointedAt(null)}
                className={`flex flex-col items-center gap-2 rounded-xl border bg-surface p-3 text-center transition duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-raised md:flex-row md:gap-3 md:text-left ${tone === "active" ? "border-accent" : "border-line"}`}
              >
                <TrustRing trust={agent.trust} />
                <span className="min-w-0">
                  <span className="block font-medium">{agent.name}</span>
                  <Status tone={tone}>{text}</Status>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

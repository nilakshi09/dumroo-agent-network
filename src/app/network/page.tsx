import type { Metadata } from "next";
import { NetworkGraph } from "@/components/network-graph";
import { LatestDecisions } from "@/components/latest-decisions";
import { TaskControls } from "@/components/task-controls";
import { PageTitle, Panel } from "@/components/ui";
import { MIN_TRUST, START_TRUST } from "@/core/limits";
import {
  MAX_REVIEW_EFFECT,
  TRUST_FOR_ACCEPTED_WORK,
  TRUST_FOR_PASSED_TEST,
  TRUST_FOR_REJECTED_WORK,
  TRUST_FOR_SELF_PRAISE,
  TRUST_FOR_TAKEOVER,
} from "@/core/trust";

export const metadata: Metadata = { title: "Network" };

const signed = (n: number) => (n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

const RULES = [
  ["Work accepted", signed(TRUST_FOR_ACCEPTED_WORK)],
  ["Work rejected, or surprise test failed", signed(TRUST_FOR_REJECTED_WORK)],
  [`Surprise test passed, while below ${START_TRUST}`, signed(TRUST_FOR_PASSED_TEST)],
  ["Taking over another agent's work", signed(TRUST_FOR_TAKEOVER)],
  ["Praise from the same owner", signed(TRUST_FOR_SELF_PRAISE)],
  ["One review, at most", `\u00b1${MAX_REVIEW_EFFECT}`],
];

export default function NetworkPage() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <PageTitle title="Network">
          Work passes from the Analyst to a quiz writer to a checker. The number
          on each agent is its trust. Select an agent to see its profile.
        </PageTitle>
        <TaskControls />
      </div>

      <div className="mt-10">
        <NetworkGraph />
      </div>

      <div className="mt-12 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <Panel>
          <h2 className="text-xl font-semibold">How partners were chosen</h2>
          <LatestDecisions />
        </Panel>
        <Panel>
          <h2 className="text-xl font-semibold">What moves trust</h2>
          <dl className="mt-4 divide-y divide-line">
            {RULES.map(([event, change]) => (
              <div key={event} className="row-hover flex justify-between gap-4 py-2.5">
                <dt>{event}</dt>
                <dd className="font-medium tabular-nums">{change}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted">
            Every agent starts at {START_TRUST}. At {MIN_TRUST} or below, it is no
            longer hired.
          </p>
        </Panel>
      </div>
    </>
  );
}

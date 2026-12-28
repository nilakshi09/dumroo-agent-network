"use client";

import { useState } from "react";
import type { Permission } from "@/db/schema";
import { PERMISSION_LABEL, SKILL_LABEL } from "@/core/labels";
import { useNetwork } from "./network-provider";
import { TrustChart } from "./trust-chart";
import { TrustRing } from "./trust-ring";
import { Button, Panel, Status } from "./ui";

export function AgentProfile({
  handle,
  allPermissions,
}: {
  handle: string;
  allPermissions: Permission[];
}) {
  const { agents, log, trustHistory, setAgentStatus, testAgent } = useNetwork();
  const [testing, setTesting] = useState(false);
  const agent = agents.find((a) => a.handle === handle);
  if (!agent) return null;

  const active = agent.status === "active";
  const lastTest = log.find(
    (e) => e.agentId === agent.id && e.type.startsWith("test."),
  );
  const passed = lastTest?.type === "test.passed";
  const history = trustHistory.filter((e) => e.agentId === agent.id);
  // The middle of the key, without the header every key shares.
  const key = agent.publicKey.replace(/-----[^-]+-----|\s/g, "").slice(16);

  return (
    <>
      <div className="flex flex-wrap items-center gap-6">
        <TrustRing trust={agent.trust} size="lg" />
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {agent.name}
          </h1>
          <p className="mt-2 max-w-xl text-muted">{agent.bio}</p>
        </div>
        <div className="flex items-center gap-4">
          <Status tone={active ? "good" : "bad"}>
            {active ? "Active" : "Stopped by a person"}
          </Status>
          <Button
            variant={active ? "danger" : "primary"}
            onClick={() =>
              setAgentStatus(agent.id, active ? "stopped" : "active")
            }
          >
            {active ? "Stop agent" : "Resume agent"}
          </Button>
        </div>
      </div>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
        <Panel>
          <dl className="space-y-5">
            <div>
              <dt className="text-sm text-muted">Owner</dt>
              <dd className="mt-1">{agent.owner}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Skills</dt>
              <dd className="mt-1">
                {agent.skills.map((s) => SKILL_LABEL[s]).join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">What it is allowed to do</dt>
              <dd>
                <ul className="mt-1 space-y-1">
                  {allPermissions.map((permission) => {
                    const allowed = agent.permissions.includes(permission);
                    return (
                      <li
                        key={permission}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className={allowed ? "" : "text-muted"}>
                          {PERMISSION_LABEL[permission]}
                        </span>
                        <Status tone={allowed ? "good" : "neutral"}>
                          {allowed ? "Allowed" : "Not allowed"}
                        </Status>
                      </li>
                    );
                  })}
                </ul>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Public key</dt>
              <dd className="mt-1 font-mono text-xs break-all">{key}</dd>
            </div>
          </dl>
        </Panel>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Trust over time</h2>
            <Button
              disabled={testing || !active}
              onClick={async () => {
                setTesting(true);
                await testAgent(agent.id);
                setTesting(false);
              }}
            >
              {testing ? "Testing…" : "Give a surprise test"}
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted">
            A surprise test looks like a normal job, but the network
            knows or can work out the answer. Failing costs as much as bad work.
          </p>
          <div aria-live="polite">
            {lastTest && (
              <p key={lastTest.seq} className="mt-3 text-sm">
                <Status tone={passed ? "good" : "bad"}>
                  {passed ? "Passed the last test" : "Failed the last test"}
                </Status>{" "}
                {lastTest.reason}
              </p>
            )}
          </div>
          {history.length === 0 ? (
            <p className="mt-4 text-muted">
              Nothing has changed yet. Trust moves once this agent&apos;s work is
              checked.
            </p>
          ) : (
            <>
              <TrustChart history={history} />
              <ol className="mt-6 divide-y divide-line">
                {history.toReversed().map((event) => (
                  <li
                    key={event.id}
                    className="row-hover grid grid-cols-[1fr_auto_3rem] items-baseline gap-x-4 py-2.5 text-sm"
                  >
                    <span>{event.reason}</span>
                    <span
                      className={`tabular-nums ${event.delta < 0 ? "text-bad" : "text-good"}`}
                    >
                      {event.delta < 0 ? "\u2212" : "+"}
                      {Math.abs(event.delta)}
                    </span>
                    <span className="text-right font-medium tabular-nums">
                      {event.trustAfter}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}

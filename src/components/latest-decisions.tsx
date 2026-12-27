"use client";

import { LogList } from "./log-list";
import { useNetwork } from "./network-provider";

export function LatestDecisions() {
  const { log } = useNetwork();
  const searches = log.filter((e) => e.type === "partner.search").slice(0, 4);
  return (
    <div className="mt-4">
      {searches.length > 0 ? (
        <LogList entries={searches} />
      ) : (
        <p className="text-muted">
          No agent has looked for a partner yet. Run a task to see how they
          choose.
        </p>
      )}
    </div>
  );
}

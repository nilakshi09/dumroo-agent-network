"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useNetwork } from "./network-provider";
import { Button } from "./ui";

/** Starts a task, or stops the one that is running. */
export function TaskControls({
  startLabel = "Run task",
  openTaskRoom = false,
}: {
  startLabel?: string;
  openTaskRoom?: boolean;
}) {
  const router = useRouter();
  const { running, startTask, stopTask } = useNetwork();
  const [waiting, setWaiting] = useState(false);

  async function press(action: () => Promise<void>) {
    setWaiting(true);
    await action();
    setWaiting(false);
  }

  if (running)
    return (
      <Button
        variant="danger"
        disabled={waiting}
        onClick={() => press(stopTask)}
      >
        <span aria-hidden className="size-2.5 rounded-xs bg-bad" />
        {waiting ? "Stopping…" : "Stop task"}
      </Button>
    );
  return (
    <Button
      variant="primary"
      disabled={waiting}
      onClick={async () => {
        await press(startTask);
        if (openTaskRoom) router.push("/task");
      }}
    >
      {waiting ? "Starting…" : startLabel}
    </Button>
  );
}

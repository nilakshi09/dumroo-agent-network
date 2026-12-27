"use client";

import { useRouter } from "next/navigation";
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

  if (running)
    return (
      <Button variant="danger" onClick={stopTask}>
        <span aria-hidden className="size-2.5 rounded-xs bg-bad" />
        Stop task
      </Button>
    );
  return (
    <Button
      variant="primary"
      onClick={async () => {
        await startTask();
        if (openTaskRoom) router.push("/task");
      }}
    >
      {startLabel}
    </Button>
  );
}

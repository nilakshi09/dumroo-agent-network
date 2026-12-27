"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Snapshot } from "@/db/queries";

/** Long enough to read each move and press Stop before the next one. */
const PAUSE_MS = 1100;

type Network = Snapshot & {
  running: boolean;
  error: string | null;
  startTask(): Promise<void>;
  stopTask(): Promise<void>;
  setAgentStatus(id: string, status: "active" | "stopped"): Promise<void>;
  /** Gives an agent a job whose answer the network already knows. */
  testAgent(id: string): Promise<void>;
  reset(): Promise<void>;
  /** Clears an error, which also lets a running task continue. */
  retry(): void;
};

const NetworkContext = createContext<Network | null>(null);

export function useNetwork(): Network {
  const network = useContext(NetworkContext);
  if (!network) throw new Error("useNetwork needs a NetworkProvider");
  return network;
}

async function call(url: string, method = "POST", body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!response?.ok)
    throw new Error("The network did not respond. Check that it is running.");
  return (await response.json()) as Snapshot;
}

/**
 * Holds the live state for every page and keeps a running task moving, even
 * while the visitor switches pages.
 */
export function NetworkProvider({
  initial,
  children,
}: {
  initial: Snapshot;
  children: ReactNode;
}) {
  const [snapshot, setSnapshot] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const taskId = snapshot.task?.id;
  const running = snapshot.task?.status === "running";

  // Each new snapshot of a running task schedules the next move.
  useEffect(() => {
    if (!running || error) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const next = await call(`/api/tasks/${taskId}/advance`);
        if (current) setSnapshot(next);
      } catch (e) {
        if (current) setError((e as Error).message);
      }
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [snapshot, running, error, taskId]);

  async function act(...request: Parameters<typeof call>) {
    setError(null);
    try {
      setSnapshot(await call(...request));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <NetworkContext
      value={{
        ...snapshot,
        running,
        error,
        startTask: () => act("/api/tasks"),
        stopTask: () => act(`/api/tasks/${taskId}/stop`),
        setAgentStatus: (id, status) =>
          act(`/api/agents/${id}`, "PATCH", { status }),
        testAgent: (id) => act(`/api/agents/${id}/test`),
        reset: () => act("/api/reset"),
        retry: () => setError(null),
      }}
    >
      {children}
    </NetworkContext>
  );
}

import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { migrate } from "drizzle-orm/libsql/migrator";
import { createDb, type Db } from "@/db/client";
import { agents, taskSteps, tasks } from "@/db/schema";
import { resetSandbox } from "@/db/seed";

export const SANDBOX = "test";

/** A fresh database file per call, so tests never touch local.db. */
export async function createTestDb() {
  const dir = mkdtempSync(join(tmpdir(), "agents-test-"));
  const db = createDb(pathToFileURL(join(dir, "test.db")).href);
  await migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

/** A fresh seeded network, with agents looked up by handle. */
export async function createNetwork() {
  const db = await createTestDb();
  await resetSandbox(db, SANDBOX);
  const rows = await db.select().from(agents);
  const agent = (handle: string) => {
    const found = rows.find((a) => a.handle === handle);
    if (!found) throw new Error(`No agent ${handle}`);
    return found;
  };
  return { db, agent };
}

/** Records a task with one step per given agent. */
export async function addTask(
  db: Db,
  status: "running" | "completed",
  steps: { agentId: string; status: "running" | "accepted" | "rejected" }[],
) {
  const taskId = randomUUID();
  await db
    .insert(tasks)
    .values({ id: taskId, sandboxId: SANDBOX, title: "Test task", status });
  const rows = steps.map((s) => ({
    id: randomUUID(),
    taskId,
    skill: "write-quiz" as const,
    ...s,
  }));
  await db.insert(taskSteps).values(rows);
  return { taskId, stepIds: rows.map((r) => r.id) };
}

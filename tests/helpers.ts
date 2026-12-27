import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { migrate } from "drizzle-orm/libsql/migrator";
import { createDb } from "@/db/client";

/** A fresh database file per call, so tests never touch local.db. */
export async function createTestDb() {
  const dir = mkdtempSync(join(tmpdir(), "agents-test-"));
  const db = createDb(pathToFileURL(join(dir, "test.db")).href);
  await migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

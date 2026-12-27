import { migrate } from "drizzle-orm/libsql/migrator";
import { ATTACKS, runAttack } from "@/attacks";
import { createDb } from "@/db/client";
import { LOCAL_SANDBOX } from "@/db/sandbox";

const wanted = process.argv.slice(2);
const ids = wanted.length > 0 ? wanted : ATTACKS.map((a) => a.id);

const db = createDb();
await migrate(db, { migrationsFolder: "drizzle" });

for (const id of ids) {
  const report = await runAttack(db, LOCAL_SANDBOX, id);
  if (!report) {
    console.error(
      `Unknown attack "${id}". Choose from: ${ATTACKS.map((a) => a.id).join(", ")}`,
    );
    process.exitCode = 1;
    continue;
  }
  console.log(`\n=== ${report.title} ===\n${report.summary}\n`);
  for (const { tried, response, blocked } of report.attempts) {
    console.log(`[${blocked ? "BLOCKED" : "GOT THROUGH"}] ${tried}`);
    console.log(`  Network: ${response}`);
  }
  console.log("\nTrust:");
  for (const { name, role, before, after } of report.trust)
    console.log(`  ${name} (${role}): ${before} -> ${after}`);
  console.log(`\n${report.conclusion}`);
}
db.$client.close();

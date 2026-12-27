import { migrate } from "drizzle-orm/libsql/migrator";
import { createDb } from "@/db/client";
import { LOCAL_SANDBOX } from "@/db/sandbox";
import { resetSandbox } from "@/db/seed";

const db = createDb();
await migrate(db, { migrationsFolder: "drizzle" });
await resetSandbox(db, LOCAL_SANDBOX);
db.$client.close();
console.log("Database ready: 5 agents and 12 made-up students.");

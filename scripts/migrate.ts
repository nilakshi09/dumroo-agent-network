import { migrate } from "drizzle-orm/libsql/migrator";
import { createDb } from "@/db/client";

const db = createDb();
await migrate(db, { migrationsFolder: "drizzle" });
db.$client.close();
console.log("Database ready.");

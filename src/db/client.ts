import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/** Local file by default; a Turso URL and token on the live site. */
export function createDb(
  url = process.env.DATABASE_URL ?? "file:local.db",
  authToken = process.env.DATABASE_AUTH_TOKEN,
) {
  return drizzle(createClient({ url, authToken }), { schema });
}

export type Db = ReturnType<typeof createDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** For helpers that run either on their own or inside a transaction. */
export type DbOrTx = Db | Tx;

let shared: Db | undefined;

export function getDb(): Db {
  return (shared ??= createDb());
}

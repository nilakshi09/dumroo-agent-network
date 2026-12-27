import {
  createClient,
  LibsqlError,
  type Client,
  type TransactionMode,
} from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * A SQLite file takes one writer at a time and refuses the rest straight away.
 * Waiting briefly and trying again lets a Stop land while an agent is writing.
 */
async function retryWhenBusy<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const busy =
        error instanceof LibsqlError && error.code.startsWith("SQLITE_BUSY");
      if (!busy || attempt === 50) throw error;
      await new Promise((done) => setTimeout(done, 5 + Math.random() * 20));
    }
  }
}

function withRetry(client: Client): Client {
  const execute = client.execute.bind(client) as (
    ...args: unknown[]
  ) => ReturnType<Client["execute"]>;
  const transaction = client.transaction.bind(client);
  client.execute = (...args: unknown[]) =>
    retryWhenBusy(() => execute(...args));
  client.transaction = (mode: TransactionMode = "write") =>
    retryWhenBusy(() => transaction(mode));
  return client;
}

/** Local file by default; a Turso URL and token on the live site. */
export function createDb(
  url = process.env.DATABASE_URL ?? "file:local.db",
  authToken = process.env.DATABASE_AUTH_TOKEN,
) {
  return drizzle(withRetry(createClient({ url, authToken })), { schema });
}

export type Db = ReturnType<typeof createDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** For helpers that run either on their own or inside a transaction. */
export type DbOrTx = Db | Tx;

let shared: Db | undefined;

export function getDb(): Db {
  return (shared ??= createDb());
}

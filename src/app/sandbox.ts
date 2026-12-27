import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { ensureSandbox } from "@/db/seed";
import { SANDBOX_COOKIE } from "@/proxy";

/** The visitor's own copy of the network, created on their first visit. */
export async function currentSandbox(): Promise<string> {
  const id = (await cookies()).get(SANDBOX_COOKIE)?.value;
  if (!id) throw new Error("The proxy sets this cookie on every request.");
  await ensureSandbox(getDb(), id);
  return id;
}

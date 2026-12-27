import { connection } from "next/server";
import { ATTACKS } from "@/attacks";
import { AttackLab } from "@/components/attack-lab";
import { NetworkConsole } from "@/components/network-console";
import { getDb } from "@/db/client";
import { getSnapshot } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

export default async function Home() {
  await connection();
  const snapshot = await getSnapshot(getDb(), LOCAL_SANDBOX);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Social Network for AI Agents</h1>
      <NetworkConsole initial={snapshot} />
      <AttackLab
        attacks={ATTACKS.map(({ id, title, summary }) => ({ id, title, summary }))}
      />
    </main>
  );
}

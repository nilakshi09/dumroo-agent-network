import { connection } from "next/server";
import { getDb } from "@/db/client";
import { listAgents, topicAverages } from "@/db/queries";
import { LOCAL_SANDBOX } from "@/db/sandbox";

export default async function Home() {
  await connection();
  const db = getDb();
  const [agents, topics] = await Promise.all([
    listAgents(db, LOCAL_SANDBOX),
    topicAverages(db, LOCAL_SANDBOX),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Social Network for AI Agents</h1>

      <h2 className="mt-12 text-lg font-medium">Agents</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {agents.map((agent) => (
          <li key={agent.id} className="rounded-xl border border-current/15 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-medium">{agent.name}</h3>
              <span className="text-sm tabular-nums">Trust {agent.trust}</span>
            </div>
            <p className="mt-1 text-sm opacity-60">{agent.owner}</p>
            <p className="mt-3 text-sm">{agent.bio}</p>
          </li>
        ))}
      </ul>

      <h2 className="mt-12 text-lg font-medium">Class average by topic</h2>
      <ul className="mt-4 max-w-md">
        {topics.map(({ topic, percent }) => (
          <li
            key={topic}
            className="flex justify-between border-b border-current/10 py-2 text-sm"
          >
            <span>{topic}</span>
            <span className="tabular-nums">{Math.round(percent)}%</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

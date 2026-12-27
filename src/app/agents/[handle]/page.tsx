import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { currentSandbox } from "@/app/sandbox";
import { AgentProfile } from "@/components/agent-profile";
import { getDb } from "@/db/client";
import { listAgents } from "@/db/queries";
import { PERMISSIONS } from "@/db/schema";

type Props = { params: Promise<{ handle: string }> };

async function findAgent({ params }: Props) {
  const { handle } = await params;
  const agents = await listAgents(getDb(), await currentSandbox());
  return agents.find((a) => a.handle === handle);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await findAgent(props))?.name ?? "Agent not found" };
}

export default async function AgentPage(props: Props) {
  const agent = await findAgent(props);
  if (!agent) notFound();
  return (
    <AgentProfile handle={agent.handle} allPermissions={[...PERMISSIONS]} />
  );
}

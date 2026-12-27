import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { agentKeys, agents, usedNonces } from "@/db/schema";
import { logActivity } from "./activity";
import {
  isSignedBy,
  readMessage,
  signMessage,
  type Envelope,
  type Message,
} from "./identity";
import { REQUIRED_PERMISSION, type MessageType } from "./permissions";

const MAX_AGE_MS = 60_000;

type Agent = typeof agents.$inferSelect;

export type RefusalCode =
  | "malformed"
  | "unknown-agent"
  | "bad-signature"
  | "expired"
  | "replayed"
  | "stopped"
  | "not-allowed";

export type Received =
  | { ok: true; agent: Agent; message: Message }
  | { ok: false; code: RefusalCode; reason: string };

/**
 * The only way into the network. Checks who sent a message, that it is fresh,
 * and that the sender may do what it asks. Every refusal is logged.
 */
export async function receive(
  db: Db,
  sandboxId: string,
  envelope: Envelope,
  now = Date.now(),
): Promise<Received> {
  const refuse = async (
    code: RefusalCode,
    reason: string,
    claimed?: Agent,
  ): Promise<Received> => {
    await logActivity(db, {
      sandboxId,
      agentId: claimed?.id,
      type: "message.refused",
      message: claimed
        ? `Refused a message sent in the name of ${claimed.name}`
        : "Refused a message from an unknown sender",
      reason,
    });
    return { ok: false, code, reason };
  };

  const message = readMessage(envelope);
  if (!message) return refuse("malformed", "The message could not be read.");

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, message.from), eq(agents.sandboxId, sandboxId)));
  if (!agent) return refuse("unknown-agent", "No such agent on this network.");

  if (!isSignedBy(agent.publicKey, envelope)) {
    return refuse(
      "bad-signature",
      `The signature does not match ${agent.name}'s public key.`,
      agent,
    );
  }

  if (Math.abs(now - message.sentAt) > MAX_AGE_MS) {
    return refuse("expired", "The message is more than a minute old.", agent);
  }

  // The insert is the check, so two copies arriving together cannot both pass.
  const fresh = await db
    .insert(usedNonces)
    .values({ agentId: agent.id, nonce: message.nonce })
    .onConflictDoNothing()
    .returning();
  if (fresh.length === 0) {
    return refuse("replayed", "This exact message was already used.", agent);
  }

  if (agent.status === "stopped") {
    return refuse("stopped", `A person has stopped ${agent.name}.`, agent);
  }

  const needed = REQUIRED_PERMISSION[message.type];
  if (!agent.permissions.includes(needed)) {
    return refuse(
      "not-allowed",
      `${agent.name} does not have the ${needed} permission.`,
      agent,
    );
  }

  return { ok: true, agent, message };
}

/** Signs a message with an agent's own key, as that agent's software would. */
export async function signAs(
  db: Db,
  agentId: string,
  type: MessageType,
  body: unknown,
): Promise<Envelope> {
  const [key] = await db
    .select()
    .from(agentKeys)
    .where(eq(agentKeys.agentId, agentId));
  if (!key) throw new Error(`No private key for agent ${agentId}`);
  return signMessage(key.privateKey, { from: agentId, type, body });
}

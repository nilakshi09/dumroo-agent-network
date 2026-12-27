import {
  generateKeyPairSync,
  randomUUID,
  sign,
  verify,
} from "node:crypto";
import { z } from "zod";
import { MESSAGE_TYPES, type MessageType } from "./permissions";

export type KeyPair = { publicKey: string; privateKey: string };

/** What travels between agents. The signature covers the exact payload text. */
export type Envelope = { payload: string; signature: string };

const messageSchema = z.object({
  from: z.string(),
  type: z.enum(MESSAGE_TYPES),
  body: z.unknown(),
  nonce: z.string().min(16).max(64),
  sentAt: z.number().int(),
});
export type Message = z.infer<typeof messageSchema>;

/** Every agent gets its own Ed25519 key pair. The public half is its identity. */
export function createKeyPair(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKey, privateKey };
}

export function signMessage(
  privateKey: string,
  message: { from: string; type: MessageType; body: unknown },
  sentAt = Date.now(),
): Envelope {
  const payload = JSON.stringify({ ...message, nonce: randomUUID(), sentAt });
  const signature = sign(null, Buffer.from(payload), privateKey);
  return { payload, signature: signature.toString("base64") };
}

export function isSignedBy(publicKey: string, envelope: Envelope): boolean {
  return verify(
    null,
    Buffer.from(envelope.payload),
    publicKey,
    Buffer.from(envelope.signature, "base64"),
  );
}

/** Reads the message inside an envelope. Nothing in it is trusted yet. */
export function readMessage(envelope: Envelope): Message | null {
  try {
    return messageSchema.parse(JSON.parse(envelope.payload));
  } catch {
    return null;
  }
}

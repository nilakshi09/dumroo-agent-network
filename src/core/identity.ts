import { generateKeyPairSync } from "node:crypto";

export type KeyPair = { publicKey: string; privateKey: string };

/** Every agent gets its own Ed25519 key pair. The public half is its identity. */
export function createKeyPair(): KeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKey, privateKey };
}

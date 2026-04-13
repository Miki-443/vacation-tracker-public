import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { env } from "../config/env.js";

const ALGORITHM = "aes-256-gcm";

const getKey = () =>
  createHash("sha256")
    .update(env.ORCHESTRATOR_SECRETS_MASTER_KEY)
    .digest();

export type EncryptedSecretPayload = {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
};

export const encryptSecret = (plaintext: string): EncryptedSecretPayload => {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion: 1,
  };
};

export const decryptSecret = (payload: {
  ciphertext: string;
  iv: string;
  authTag: string;
}): string => {
  const key = getKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(payload.iv, "base64"));
  decipher.setAuthTag(Buffer.from(payload.authTag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
};

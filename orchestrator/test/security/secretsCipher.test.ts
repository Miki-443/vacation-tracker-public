import { beforeEach, describe, expect, it, vi } from "vitest";

describe("secretsCipher", () => {
  beforeEach(() => {
    process.env.ORCHESTRATOR_SECRETS_MASTER_KEY = "unit-test-master-key-1234567890";
    vi.resetModules();
  });

  it("encrypts and decrypts secret values", async () => {
    const { encryptSecret, decryptSecret } = await import("../../src/security/secretsCipher.js");
    const payload = encryptSecret("super-secret-value");
    const decrypted = decryptSecret(payload);

    expect(payload.keyVersion).toBe(1);
    expect(payload.ciphertext).not.toBe("super-secret-value");
    expect(decrypted).toBe("super-secret-value");
  });

  it("uses a random IV so ciphertext changes for identical input", async () => {
    const { encryptSecret } = await import("../../src/security/secretsCipher.js");
    const first = encryptSecret("same-input");
    const second = encryptSecret("same-input");

    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("rejects tampered payloads", async () => {
    const { encryptSecret, decryptSecret } = await import("../../src/security/secretsCipher.js");
    const payload = encryptSecret("do-not-tamper");
    const tampered = {
      ...payload,
      authTag: payload.authTag.slice(0, -2) + "ab",
    };

    expect(() => decryptSecret(tampered)).toThrow();
  });
});


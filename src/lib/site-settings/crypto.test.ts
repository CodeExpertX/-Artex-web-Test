import { describe, expect, it } from "vitest";
import { decryptSetting, encryptSetting } from "@/lib/site-settings/crypto";

const secret = "test-secret-for-encrypted-settings-32-characters-minimum";

describe("encrypted site settings", () => {
  it("encrypts values with authenticated encryption and decrypts them", () => {
    const ciphertext = encryptSetting("private NVIDIA key", secret);
    expect(ciphertext).not.toContain("private NVIDIA key");
    expect(decryptSetting(ciphertext, secret)).toBe("private NVIDIA key");
    expect(encryptSetting("private NVIDIA key", secret)).not.toBe(ciphertext);
  });

  it("rejects a wrong key and tampered ciphertext", () => {
    const ciphertext = encryptSetting("private NVIDIA key", secret);
    expect(() => decryptSetting(ciphertext, `${secret}wrong`)).toThrow();

    const payload = JSON.parse(ciphertext) as { ciphertext: string };
    payload.ciphertext = `${payload.ciphertext[0] === "A" ? "B" : "A"}${payload.ciphertext.slice(1)}`;
    expect(() => decryptSetting(JSON.stringify(payload), secret)).toThrow();
  });

  it("requires a strong server-side encryption secret", () => {
    expect(() => encryptSetting("value", "too-short")).toThrow();
  });
});

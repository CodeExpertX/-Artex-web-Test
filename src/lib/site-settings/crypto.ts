import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const SETTINGS_SALT = Buffer.from("artex-site-settings-v1");
const SETTINGS_INFO = Buffer.from("encrypted-settings-aes-256-gcm");

type EncryptedSetting = {
  version: 1;
  iv: string;
  tag: string;
  ciphertext: string;
};

function deriveKey(secret: string) {
  if (secret.length < 32) throw new Error("A strong server-side secret is required for settings encryption.");
  return Buffer.from(hkdfSync("sha256", secret, SETTINGS_SALT, SETTINGS_INFO, 32));
}

export function encryptSetting(value: string, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const payload: EncryptedSetting = {
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };
  return JSON.stringify(payload);
}

export function decryptSetting(value: string, secret: string) {
  let payload: unknown;
  try {
    payload = JSON.parse(value);
  } catch {
    throw new Error("Stored setting is not valid encrypted data.");
  }

  if (
    !payload || typeof payload !== "object" ||
    !("version" in payload) || payload.version !== 1 ||
    !("iv" in payload) || typeof payload.iv !== "string" ||
    !("tag" in payload) || typeof payload.tag !== "string" ||
    !("ciphertext" in payload) || typeof payload.ciphertext !== "string"
  ) {
    throw new Error("Stored setting is not valid encrypted data.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    deriveKey(secret),
    Buffer.from(payload.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

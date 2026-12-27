import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const OWNER_ACCESS_COOKIE_NAME = "artex_owner_access";
export const OWNER_ACCESS_TTL_SECONDS = 60 * 60 * 24 * 7;
export const OWNER_ACCESS_USER = {
  id: "artex-owner-access",
  name: "Artex Owner",
} as const;

function readOwnerCode(env: NodeJS.ProcessEnv = process.env) {
  const value = env.ARTEX_OWNER_ACCESS_CODE?.trim();
  return value && value.length >= 32 ? value : undefined;
}

export function isOwnerAccessCodeConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(readOwnerCode(env));
}

export function ownerAccessEmail(env: NodeJS.ProcessEnv = process.env) {
  const code = readOwnerCode(env);
  if (!code) return "owner-access@artex.invalid";
  const suffix = createHash("sha256").update(code).digest("hex").slice(0, 20);
  return `owner-${suffix}@artex.invalid`;
}

export function verifyOwnerAccessCode(candidate: unknown, env: NodeJS.ProcessEnv = process.env) {
  const configured = readOwnerCode(env);
  if (!configured || typeof candidate !== "string" || candidate.length > 512) return false;

  const expected = createHash("sha256").update(configured).digest();
  const supplied = createHash("sha256").update(candidate).digest();
  return timingSafeEqual(expected, supplied);
}

function signOwnerPayload(payload: string, code: string) {
  return createHmac("sha256", code).update(payload).digest("base64url");
}

export function createOwnerAccessToken(
  env: NodeJS.ProcessEnv = process.env,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const code = readOwnerCode(env);
  if (!code) throw new Error("Owner access is not configured.");

  const payload = `${nowSeconds}.${randomBytes(16).toString("base64url")}`;
  return `${payload}.${signOwnerPayload(payload, code)}`;
}

export function verifyOwnerAccessToken(
  token: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const code = readOwnerCode(env);
  if (!code || !token || token.length > 256) return false;

  const [issuedAtValue, nonce, signature, extra] = token.split(".");
  if (!issuedAtValue || !nonce || !signature || extra !== undefined) return false;
  if (
    !/^\d{1,12}$/.test(issuedAtValue) ||
    !/^[A-Za-z0-9_-]{20,32}$/.test(nonce) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature)
  ) return false;

  const issuedAt = Number(issuedAtValue);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > nowSeconds || nowSeconds - issuedAt > OWNER_ACCESS_TTL_SECONDS) {
    return false;
  }

  const expected = Buffer.from(signOwnerPayload(`${issuedAtValue}.${nonce}`, code));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length) return false;
  return timingSafeEqual(expected, supplied);
}

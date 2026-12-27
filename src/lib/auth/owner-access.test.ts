import { describe, expect, it } from "vitest";
import {
  createOwnerAccessToken,
  isOwnerAccessCodeConfigured,
  OWNER_ACCESS_TTL_SECONDS,
  verifyOwnerAccessCode,
  verifyOwnerAccessToken,
} from "@/lib/auth/owner-access";

const code = "test-owner-code-that-is-strong-and-at-least-32-characters";
const env = { NODE_ENV: "test", ARTEX_OWNER_ACCESS_CODE: code } as NodeJS.ProcessEnv;

describe("owner access code", () => {
  it("requires a long configured code and compares the submitted code exactly", () => {
    expect(isOwnerAccessCodeConfigured({ ...env, ARTEX_OWNER_ACCESS_CODE: "short" })).toBe(false);
    expect(isOwnerAccessCodeConfigured(env)).toBe(true);
    expect(verifyOwnerAccessCode(code, env)).toBe(true);
    expect(verifyOwnerAccessCode(`${code} `, env)).toBe(false);
    expect(verifyOwnerAccessCode("x".repeat(513), env)).toBe(false);
  });

  it("signs expiring tokens and rejects tampering, expiry, and code rotation", () => {
    const now = 1_800_000_000;
    const token = createOwnerAccessToken(env, now);

    expect(verifyOwnerAccessToken(token, env, now + 1)).toBe(true);
    expect(verifyOwnerAccessToken(`${token}x`, env, now + 1)).toBe(false);
    expect(verifyOwnerAccessToken(token, env, now + OWNER_ACCESS_TTL_SECONDS + 1)).toBe(false);
    expect(verifyOwnerAccessToken(token, { ...env, ARTEX_OWNER_ACCESS_CODE: `${code} rotated` }, now + 1)).toBe(false);
  });
});

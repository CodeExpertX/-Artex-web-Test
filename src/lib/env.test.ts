import { describe, expect, it } from "vitest";
import { getServerConfigStatus, parseServerConfig } from "@/lib/env";

const validDevelopmentEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "development",
  DATABASE_URL: "postgresql://localhost:5432/artex_dev",
  BETTER_AUTH_SECRET: "development-secret-material-that-is-long-enough",
};

const validProductionEnv: NodeJS.ProcessEnv = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://db.example.test:5432/artex?sslmode=verify-full",
  BETTER_AUTH_SECRET: "a-production-secret-long-enough-to-pass-validation",
  BETTER_AUTH_URL: "https://artex.example.test",
  BETTER_AUTH_TRUSTED_PROXIES: "192.0.2.10/32",
  SMTP_URL: "smtps://mail.example.test:465",
  EMAIL_FROM: "Artex <noreply@example.test>",
};

describe("server environment configuration", () => {
  it("accepts a local PostgreSQL URL and a sufficiently long auth secret", () => {
    const result = parseServerConfig(validDevelopmentEnv);

    expect(result.status.ready).toBe(true);
    expect(result.config?.databaseUrl).toBe(validDevelopmentEnv.DATABASE_URL);
    expect(result.status.emailVerificationEnabled).toBe(false);
  });

  it("still requires the canonical HTTPS auth URL in production", () => {
    const result = getServerConfigStatus({
      ...validDevelopmentEnv,
      NODE_ENV: "production",
    });

    expect(result.ready).toBe(false);
    expect(result.missing).toEqual(["BETTER_AUTH_URL"]);
  });

  it("allows basic production login without SMTP or trusted proxy settings", () => {
    const basicProductionEnv = { ...validProductionEnv };
    delete basicProductionEnv.BETTER_AUTH_TRUSTED_PROXIES;
    delete basicProductionEnv.SMTP_URL;
    delete basicProductionEnv.EMAIL_FROM;

    const result = parseServerConfig(basicProductionEnv);

    expect(result.status.ready).toBe(true);
    expect(result.status.missing).toEqual([]);
    expect(result.status.emailVerificationEnabled).toBe(false);
    expect(result.config?.trustedProxies).toEqual([]);
    expect(result.config?.smtpUrl).toBeUndefined();
    expect(result.config?.emailFrom).toBeUndefined();
  });

  it("accepts a fully configured production environment with certificate verification", () => {
    const result = parseServerConfig(validProductionEnv);

    expect(result.status.ready).toBe(true);
    expect(result.status.emailVerificationEnabled).toBe(true);
    expect(result.config?.trustedProxies).toEqual(["192.0.2.10/32"]);
  });

  it("rejects short secrets, insecure production URLs, and wildcard origins", () => {
    const result = getServerConfigStatus({
      ...validProductionEnv,
      DATABASE_URL: "postgresql://db.example.test:5432/artex?sslmode=require",
      BETTER_AUTH_SECRET: "short",
      BETTER_AUTH_URL: "http://artex.example.test",
      BETTER_AUTH_TRUSTED_ORIGINS: "https://*.example.test",
    });

    expect(result.invalid).toEqual(expect.arrayContaining([
      "DATABASE_URL",
      "BETTER_AUTH_SECRET",
      "BETTER_AUTH_URL",
      "BETTER_AUTH_TRUSTED_ORIGINS",
    ]));
  });

  it("rejects non-SMTP schemes and malformed sender headers", () => {
    const result = getServerConfigStatus({
      ...validDevelopmentEnv,
      SMTP_URL: "https://mail.example.test",
      EMAIL_FROM: "Artex\r\nBcc: attacker@example.test",
    });

    expect(result.invalid).toEqual(expect.arrayContaining(["SMTP_URL", "EMAIL_FROM"]));
    expect(result.emailVerificationEnabled).toBe(false);
  });

  it("rejects overly broad trusted proxy ranges", () => {
    const result = getServerConfigStatus({
      ...validProductionEnv,
      BETTER_AUTH_TRUSTED_PROXIES: "0.0.0.0/0",
    });

    expect(result.invalid).toContain("BETTER_AUTH_TRUSTED_PROXIES");
  });
});

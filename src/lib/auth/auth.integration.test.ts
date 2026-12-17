import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createAuth } from "@/lib/auth";
import type { VerificationEmailMessage } from "@/lib/auth/email";
import type { AppDatabase } from "@/lib/db";
import { applicationSchema, authSchema } from "@/lib/db/schema";
import type { ArtexServerConfig } from "@/lib/env";

const baseUrl = "http://localhost:3000";
const validPassword = "a-long-test-password-that-is-never-reused";

function jsonRequest(
  path: string,
  body: unknown,
  origin = baseUrl,
  cookie?: string,
  forwardedFor?: string,
) {
  const headers = new Headers({
    "content-type": "application/json",
    origin,
  });
  if (cookie) headers.set("cookie", cookie);
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);

  return new Request(`${baseUrl}/api/auth${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("Better Auth with the PostgreSQL schema", () => {
  const client = new PGlite();
  let database: ReturnType<typeof drizzlePglite>;
  let auth: ReturnType<typeof createAuth>;

  beforeAll(async () => {
    database = drizzlePglite(client, { schema: applicationSchema });
    await migrate(database, { migrationsFolder: "./drizzle" });

    const config: ArtexServerConfig = {
      databaseUrl: "postgresql://pglite.test/artex_test",
      authSecret: randomBytes(32).toString("base64url"),
      authBaseUrl: baseUrl,
      trustedOrigins: [],
      trustedProxies: [],
    };

    auth = createAuth(database as unknown as AppDatabase, config);
  }, 30_000);

  afterAll(async () => {
    await client.close();
  });

  it("creates an account, persists a session, and revokes it on sign out", async () => {
    const email = "auth-flow@example.test";
    const signup = await auth.handler(jsonRequest("/sign-up/email", {
      name: "Test User",
      email,
      password: validPassword,
    }));

    expect(signup.status).toBe(200);
    const signupBody = await signup.json() as { user?: { id?: string; email?: string; password?: string } };
    expect(signupBody.user?.id).toBeTruthy();
    expect(signupBody.user?.email).toBe(email);
    expect(signupBody.user).not.toHaveProperty("password");
    const storedAccounts = await database.select().from(authSchema.account);
    const credentialAccount = storedAccounts.find((account) => account.userId === signupBody.user?.id);
    expect(credentialAccount?.password).toBeTruthy();
    expect(credentialAccount?.password).not.toBe(validPassword);

    const cookie = signup.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    expect(cookie).toContain("artex.session_token=");

    const sessionResponse = await auth.handler(new Request(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    }));
    expect(sessionResponse.status).toBe(200);
    const sessionBody = await sessionResponse.json() as { user?: { email?: string }; session?: { id?: string } };
    expect(sessionBody.user?.email).toBe(email);
    expect(sessionBody.session?.id).toBeTruthy();

    const signout = await auth.handler(jsonRequest("/sign-out", {}, baseUrl, cookie));
    expect(signout.status).toBe(200);

    const revokedSession = await auth.handler(new Request(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    }));
    expect(await revokedSession.json()).toBeNull();
  });

  it("applies the persistent email sign-in rate limit", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await auth.handler(jsonRequest("/sign-in/email", {
        email: "unknown-user@example.test",
        password: validPassword,
      }));
      expect(response.status).not.toBe(429);
    }

    const limitedResponse = await auth.handler(jsonRequest("/sign-in/email", {
      email: "unknown-user@example.test",
      password: validPassword,
    }));
    expect(limitedResponse.status).toBe(429);
  });

  it("requires an emailed verification link when email delivery is configured", async () => {
    const verificationMessages: VerificationEmailMessage[] = [];
    const verifiedAuth = createAuth(
      database as unknown as AppDatabase,
      {
        databaseUrl: "postgresql://pglite.test/artex_test",
        authSecret: randomBytes(32).toString("base64url"),
        authBaseUrl: baseUrl,
        trustedOrigins: [],
        trustedProxies: [],
        smtpUrl: "smtps://mailer.example.test",
        emailFrom: "Artex <noreply@example.test>",
      },
      async (message) => { verificationMessages.push(message); },
    );

    const signup = await verifiedAuth.handler(jsonRequest("/sign-up/email", {
      name: "Verified User",
      email: "verified-user@example.test",
      password: validPassword,
      callbackURL: "/",
    }, baseUrl, undefined, "192.0.2.44"));

    expect(signup.status).toBe(200);
    expect(signup.headers.getSetCookie().join("; ")).not.toContain("artex.session_token=");
    expect(verificationMessages).toHaveLength(1);
    expect(verificationMessages[0]?.email).toBe("verified-user@example.test");

    const signInBeforeVerification = await verifiedAuth.handler(jsonRequest("/sign-in/email", {
      email: "verified-user@example.test",
      password: validPassword,
    }, baseUrl, undefined, "192.0.2.44"));
    expect(signInBeforeVerification.status).toBe(403);
    const unverifiedError = await signInBeforeVerification.json() as { code?: string };
    expect(unverifiedError.code).toBe("EMAIL_NOT_VERIFIED");
    expect(verificationMessages).toHaveLength(2);

    const verifyResponse = await verifiedAuth.handler(
      new Request(verificationMessages[1]!.verificationUrl),
    );
    expect(verifyResponse.status).toBe(302);
    const cookie = verifyResponse.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    expect(cookie).toContain("artex.session_token=");

    const sessionResponse = await verifiedAuth.handler(new Request(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie },
    }));
    const sessionBody = await sessionResponse.json() as { user?: { email?: string; emailVerified?: boolean } };
    expect(sessionBody.user?.email).toBe("verified-user@example.test");
    expect(sessionBody.user?.emailVerified).toBe(true);
  });

  it("rejects short passwords and cross-origin sign-up attempts", async () => {
    const shortPassword = await auth.handler(jsonRequest("/sign-up/email", {
      name: "Short Password",
      email: "short-password@example.test",
      password: "short",
    }));
    expect(shortPassword.status).toBeGreaterThanOrEqual(400);

    const crossOrigin = await auth.handler(new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://attacker.invalid",
        "sec-fetch-site": "cross-site",
        "sec-fetch-mode": "cors",
      },
      body: JSON.stringify({
        name: "Cross Origin",
        email: "cross-origin@example.test",
        password: validPassword,
      }),
    }));
    expect(crossOrigin.status).toBe(403);
  });
});

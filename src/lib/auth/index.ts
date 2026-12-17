import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { getDatabase, type AppDatabase } from "@/lib/db";
import { authSchema } from "@/lib/db/schema";
import { createVerificationEmailSender } from "@/lib/auth/email";
import type { VerificationEmailSender } from "@/lib/auth/email";
import type { ArtexServerConfig } from "@/lib/env";
import { getServerConfig } from "@/lib/env";

export function createAuth(
  database: AppDatabase,
  config: ArtexServerConfig,
  sendVerificationEmail: VerificationEmailSender = createVerificationEmailSender(config),
) {
  const isProduction = process.env.NODE_ENV === "production";
  const emailVerificationEnabled = Boolean(config.smtpUrl && config.emailFrom);

  return betterAuth({
    appName: "Artex",
    baseURL: config.authBaseUrl,
    basePath: "/api/auth",
    secret: config.authSecret,
    database: drizzleAdapter(database, {
      provider: "pg",
      schema: authSchema,
      transaction: true,
    }),
    trustedOrigins: config.trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      autoSignIn: !emailVerificationEnabled,
      requireEmailVerification: emailVerificationEnabled,
    },
    emailVerification: emailVerificationEnabled
      ? {
          sendOnSignUp: true,
          sendOnSignIn: true,
          autoSignInAfterVerification: true,
          expiresIn: 60 * 60,
          sendVerificationEmail: async ({ user, url, token }) => {
            await sendVerificationEmail({ email: user.email, verificationUrl: url, token });
          },
        }
      : undefined,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 12,
      cookieCache: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
      },
    },
    advanced: {
      disableOriginCheck: false,
      useSecureCookies: isProduction,
      cookiePrefix: "artex",
      ...(config.trustedProxies.length
        ? { ipAddress: { trustedProxies: config.trustedProxies } }
        : {}),
    },
  });
}

export type ArtexAuth = ReturnType<typeof createAuth>;

let authInstance: ArtexAuth | undefined;

export function getAuth(): ArtexAuth {
  if (!authInstance) {
    const config = getServerConfig();
    authInstance = createAuth(getDatabase(), config);
  }

  return authInstance;
}

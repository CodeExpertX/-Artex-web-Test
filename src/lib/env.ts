import { isIP } from "node:net";

export type ArtexServerConfig = {
  databaseUrl: string;
  authSecret: string;
  authBaseUrl?: string;
  trustedOrigins: string[];
  trustedProxies: string[];
  smtpUrl?: string;
  emailFrom?: string;
};

export type ServerConfigStatus = {
  ready: boolean;
  missing: string[];
  invalid: string[];
  emailVerificationEnabled: boolean;
};

type ParsedServerConfig = {
  config: ArtexServerConfig | null;
  status: ServerConfigStatus;
};

function normalizedValue(env: NodeJS.ProcessEnv, key: string) {
  return env[key]?.trim() || undefined;
}

function parseDatabaseUrl(value: string, isProduction: boolean) {
  if (!/^postgres(?:ql)?:\/\//i.test(value)) return false;

  try {
    const url = new URL(value);
    if (!url.hostname || url.pathname.length < 2) return false;

    if (
      isProduction &&
      ((url.searchParams.has("sslmode") && url.searchParams.get("sslmode") !== "verify-full") ||
        url.searchParams.has("ssl"))
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function getDatabaseUrl(env: NodeJS.ProcessEnv = process.env) {
  const databaseUrl = normalizedValue(env, "DATABASE_URL");
  if (!databaseUrl || !parseDatabaseUrl(databaseUrl, env.NODE_ENV === "production")) {
    throw new Error("A valid DATABASE_URL is required.");
  }
  return databaseUrl;
}

function parseHttpsOrigin(value: string, isProduction: boolean): string | null {
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "https:" && !(url.protocol === "http:" && !isProduction)) ||
      url.username ||
      url.password ||
      url.hostname.includes("*") ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function parseSmtpUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      !["smtp:", "smtps:"].includes(url.protocol) ||
      !url.hostname ||
      (url.pathname !== "" && url.pathname !== "/") ||
      url.search ||
      url.hash ||
      (url.username && !url.password)
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

function parseTrustedOrigins(value: string | undefined, isProduction: boolean) {
  if (!value) return { origins: [], valid: true };

  const entries = value.split(",").map((origin) => origin.trim()).filter(Boolean);
  const origins = entries.map((origin) => parseHttpsOrigin(origin, isProduction));
  const valid = entries.length > 0 && origins.every((origin) => origin !== null);

  return {
    origins: valid ? (origins as string[]) : [],
    valid,
  };
}

function isValidProxyCidr(value: string) {
  const [address, prefix, ...extra] = value.split("/");
  if (!address || extra.length > 0) return false;

  const addressFamily = isIP(address);
  if (addressFamily === 0) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;

  const numericPrefix = Number(prefix);
  const maxPrefix = addressFamily === 4 ? 32 : 128;
  const minimumPrefix = addressFamily === 4 ? 24 : 64;
  return numericPrefix >= minimumPrefix && numericPrefix <= maxPrefix;
}

function parseTrustedProxies(value: string | undefined) {
  if (!value) return { proxies: [], valid: true };

  const entries = value.split(",").map((proxy) => proxy.trim()).filter(Boolean);
  return {
    proxies: entries,
    valid: entries.length > 0 && entries.every(isValidProxyCidr),
  };
}

export function parseServerConfig(env: NodeJS.ProcessEnv = process.env): ParsedServerConfig {
  const isProduction = env.NODE_ENV === "production";
  const missing: string[] = [];
  const invalid: string[] = [];

  const databaseUrl = normalizedValue(env, "DATABASE_URL");
  if (!databaseUrl) missing.push("DATABASE_URL");
  else if (!parseDatabaseUrl(databaseUrl, isProduction)) invalid.push("DATABASE_URL");

  const authSecret = normalizedValue(env, "BETTER_AUTH_SECRET");
  if (!authSecret) missing.push("BETTER_AUTH_SECRET");
  else if (authSecret.length < 32) invalid.push("BETTER_AUTH_SECRET");

  const configuredBaseUrl = normalizedValue(env, "BETTER_AUTH_URL");
  let authBaseUrl: string | undefined;
  if (!configuredBaseUrl && isProduction) {
    missing.push("BETTER_AUTH_URL");
  } else if (configuredBaseUrl) {
    authBaseUrl = parseHttpsOrigin(configuredBaseUrl, isProduction) ?? undefined;
    if (!authBaseUrl) invalid.push("BETTER_AUTH_URL");
  }

  const trustedOrigins = parseTrustedOrigins(
    normalizedValue(env, "BETTER_AUTH_TRUSTED_ORIGINS"),
    isProduction,
  );
  if (!trustedOrigins.valid) invalid.push("BETTER_AUTH_TRUSTED_ORIGINS");

  const configuredTrustedProxies = normalizedValue(env, "BETTER_AUTH_TRUSTED_PROXIES");
  const trustedProxies = parseTrustedProxies(configuredTrustedProxies);
  if (!trustedProxies.valid) invalid.push("BETTER_AUTH_TRUSTED_PROXIES");

  const smtpUrl = normalizedValue(env, "SMTP_URL");
  const emailFrom = normalizedValue(env, "EMAIL_FROM");
  if (smtpUrl && !parseSmtpUrl(smtpUrl)) invalid.push("SMTP_URL");
  if (emailFrom && /[\r\n]/.test(emailFrom)) invalid.push("EMAIL_FROM");
  if (smtpUrl && !emailFrom) missing.push("EMAIL_FROM");
  if (emailFrom && !smtpUrl) missing.push("SMTP_URL");

  const emailVerificationEnabled = Boolean(
    smtpUrl && emailFrom && parseSmtpUrl(smtpUrl) && !/[\r\n]/.test(emailFrom),
  );
  const status: ServerConfigStatus = {
    ready: missing.length === 0 && invalid.length === 0,
    missing: [...new Set(missing)],
    invalid: [...new Set(invalid)],
    emailVerificationEnabled,
  };

  if (!status.ready || !databaseUrl || !authSecret) {
    return { config: null, status };
  }

  return {
    config: {
      databaseUrl,
      authSecret,
      authBaseUrl,
      trustedOrigins: trustedOrigins.origins,
      trustedProxies: trustedProxies.proxies,
      smtpUrl,
      emailFrom,
    },
    status,
  };
}

export function getServerConfig(): ArtexServerConfig {
  const { config, status } = parseServerConfig();
  if (!config) {
    const problems = [...status.missing, ...status.invalid];
    throw new Error(`Artex server configuration is incomplete or invalid: ${problems.join(", ") || "unknown configuration error"}.`);
  }

  return config;
}

export function getServerConfigStatus(env: NodeJS.ProcessEnv = process.env): ServerConfigStatus {
  return parseServerConfig(env).status;
}

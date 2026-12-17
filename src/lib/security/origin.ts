import type { ArtexServerConfig } from "@/lib/env";

export function isTrustedMutationOrigin(
  request: Request,
  config: Pick<ArtexServerConfig, "authBaseUrl" | "trustedOrigins">,
): boolean {
  const value = request.headers.get("origin");
  if (!value) return false;

  let origin: URL;
  try {
    origin = new URL(value);
  } catch {
    return false;
  }

  if (origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    return false;
  }

  const allowedOrigins = new Set(config.trustedOrigins);
  if (config.authBaseUrl) allowedOrigins.add(config.authBaseUrl);
  else {
    try {
      allowedOrigins.add(new URL(request.url).origin);
    } catch {
      return false;
    }
  }

  return allowedOrigins.has(origin.origin);
}

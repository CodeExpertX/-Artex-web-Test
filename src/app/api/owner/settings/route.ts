import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";
import { getCurrentSession } from "@/lib/auth/session";
import { deleteSiteSetting, getGlobalSiteTheme, getStoredNvidiaApiKey, NVIDIA_API_KEY_SETTING, setEncryptedSetting, SITE_THEME_SETTING } from "@/lib/site-settings/store";
import { getDatabase } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { InvalidJsonBodyError, readJsonBody, RequestBodyTooLargeError } from "@/lib/conversations/validation";
import { isTrustedMutationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function requireOwner() {
  const session = await getCurrentSession();
  return Boolean(session?.isOwner);
}

export async function GET() {
  if (isLocalAuthPreviewEnabled()) {
    return Response.json({
      apiKeyConfigured: false,
      apiKeySource: "none",
      globalTheme: null,
    }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!await requireOwner()) return jsonError("Owner access is required.", 403);

  try {
    const config = getServerConfig();
    const database = getDatabase();
    const storedKey = await getStoredNvidiaApiKey(database, config.authSecret);
    const environmentKey = process.env.NVIDIA_API_KEY?.trim();
    const globalTheme = await getGlobalSiteTheme(database, config.authSecret);

    return Response.json({
      apiKeyConfigured: Boolean(storedKey || environmentKey),
      apiKeySource: storedKey ? "dashboard" : environmentKey ? "environment" : "none",
      globalTheme,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not load owner settings.");
    return jsonError("Owner settings are unavailable. Check the database and server configuration.", 503);
  }
}

export async function PATCH(request: Request) {
  if (isLocalAuthPreviewEnabled()) {
    return jsonError("Owner settings cannot be changed in local preview.", 403);
  }
  if (!await requireOwner()) return jsonError("Owner access is required.", 403);

  let config;
  try {
    config = getServerConfig();
  } catch {
    return jsonError("Owner settings are unavailable. Check the server configuration.", 503);
  }

  if (!isTrustedMutationOrigin(request, config)) return jsonError("This request origin is not allowed.", 403);
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    return jsonError("Send a JSON request body.", 415);
  }

  let payload: unknown;
  try {
    payload = await readJsonBody(request, 4_096);
  } catch (requestError) {
    if (requestError instanceof RequestBodyTooLargeError) return jsonError("The request is too large.", 413);
    if (requestError instanceof InvalidJsonBodyError) return jsonError("The request body is not valid JSON.", 400);
    return jsonError("The request body could not be read.", 400);
  }

  if (!payload || typeof payload !== "object") return jsonError("Provide an owner setting to update.", 400);
  const body = payload as { apiKey?: unknown; globalTheme?: unknown };
  const hasApiKey = Object.hasOwn(body, "apiKey");
  const hasTheme = Object.hasOwn(body, "globalTheme");
  if (!hasApiKey && !hasTheme) return jsonError("Provide an owner setting to update.", 400);

  if (hasApiKey && body.apiKey !== null) {
    if (
      typeof body.apiKey !== "string" ||
      !body.apiKey.trim() ||
      body.apiKey.trim().length > 512 ||
      /[\r\n]/.test(body.apiKey)
    ) {
      return jsonError("Enter a valid API key or choose Remove saved key.", 400);
    }
  }

  if (hasTheme && body.globalTheme !== null && body.globalTheme !== "dark" && body.globalTheme !== "light") {
    return jsonError("Choose Dark, Light, or Use visitor preference.", 400);
  }

  try {
    const database = getDatabase();
    if (hasApiKey) {
      if (body.apiKey === null) await deleteSiteSetting(database, NVIDIA_API_KEY_SETTING);
      else await setEncryptedSetting(database, NVIDIA_API_KEY_SETTING, (body.apiKey as string).trim(), config.authSecret);
    }

    if (hasTheme) {
      if (body.globalTheme === null) await deleteSiteSetting(database, SITE_THEME_SETTING);
      else await setEncryptedSetting(database, SITE_THEME_SETTING, body.globalTheme as "dark" | "light", config.authSecret);
    }

    const storedKey = await getStoredNvidiaApiKey(database, config.authSecret);
    const environmentKey = process.env.NVIDIA_API_KEY?.trim();
    const globalTheme = await getGlobalSiteTheme(database, config.authSecret);

    return Response.json({
      apiKeyConfigured: Boolean(storedKey || environmentKey),
      apiKeySource: storedKey ? "dashboard" : environmentKey ? "environment" : "none",
      globalTheme,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not save owner settings.");
    return jsonError("Owner settings could not be saved. Check the database migrations and server configuration.", 503);
  }
}

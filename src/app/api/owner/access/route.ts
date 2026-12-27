import { cookies } from "next/headers";
import { consumeOwnerAccessAttempt } from "@/lib/auth/owner-access-rate-limit";
import {
  createOwnerAccessToken,
  isOwnerAccessCodeConfigured,
  OWNER_ACCESS_COOKIE_NAME,
  OWNER_ACCESS_TTL_SECONDS,
  OWNER_ACCESS_USER,
  ownerAccessEmail,
  verifyOwnerAccessCode,
} from "@/lib/auth/owner-access";
import { getDatabase } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { InvalidJsonBodyError, readJsonBody, RequestBodyTooLargeError } from "@/lib/conversations/validation";
import { getServerConfig } from "@/lib/env";
import { isTrustedMutationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

function error(message: string, status: number, headers?: HeadersInit) {
  return Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export async function POST(request: Request) {
  let config;
  try {
    config = getServerConfig();
  } catch {
    return error("Owner access is unavailable. Check the server configuration.", 503);
  }
  if (!isTrustedMutationOrigin(request, config)) return error("This request origin is not allowed.", 403);
  if (!isOwnerAccessCodeConfigured()) return error("Owner access is not configured on this server.", 503);
  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    return error("Send a JSON request body.", 415);
  }

  let payload: unknown;
  try {
    payload = await readJsonBody(request, 1_024);
  } catch (requestError) {
    if (requestError instanceof RequestBodyTooLargeError) return error("The request is too large.", 413);
    if (requestError instanceof InvalidJsonBodyError) return error("The request body is not valid JSON.", 400);
    return error("The request body could not be read.", 400);
  }

  const candidate = payload && typeof payload === "object" && "code" in payload
    ? payload.code
    : undefined;
  if (typeof candidate !== "string" || candidate.length > 512) {
    return error("Enter the owner access code.", 400);
  }

  try {
    const database = getDatabase();
    const rateLimit = await consumeOwnerAccessAttempt(database);
    if (!rateLimit.allowed) {
      return error("Too many attempts. Wait a minute and try again.", 429, {
        "Retry-After": String(rateLimit.retryAfterSeconds),
      });
    }

    if (!verifyOwnerAccessCode(candidate)) return error("The owner access code is incorrect.", 401);

    const now = new Date();
    const email = ownerAccessEmail();
    await database
      .insert(user)
      .values({
        id: OWNER_ACCESS_USER.id,
        name: OWNER_ACCESS_USER.name,
        email,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: user.id,
        set: {
          name: OWNER_ACCESS_USER.name,
          email,
          emailVerified: true,
          updatedAt: now,
        },
      });

    const cookieStore = await cookies();
    cookieStore.set(OWNER_ACCESS_COOKIE_NAME, createOwnerAccessToken(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: OWNER_ACCESS_TTL_SECONDS,
    });

    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not establish owner access.");
    return error("Owner access is temporarily unavailable. Check server/database configuration.", 503);
  }
}

export async function DELETE(request: Request) {
  let config;
  try {
    config = getServerConfig();
  } catch {
    return error("Owner access is unavailable. Check the server configuration.", 503);
  }
  if (!isTrustedMutationOrigin(request, config)) return error("This request origin is not allowed.", 403);
  (await cookies()).delete(OWNER_ACCESS_COOKIE_NAME);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

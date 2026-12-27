import { getCurrentSession } from "@/lib/auth/session";
import { consumeConversationRequest } from "@/lib/conversations/rate-limit";
import {
  ConversationConflictError,
  ConversationNotFoundError,
  createConversationTurn,
  listUserConversations,
} from "@/lib/conversations/service";
import {
  InvalidJsonBodyError,
  parseCreateConversationInput,
  readJsonBody,
  RequestBodyTooLargeError,
} from "@/lib/conversations/validation";
import { getDatabase, type AppDatabase } from "@/lib/db";
import { getServerConfig, getServerConfigStatus } from "@/lib/env";
import {
  completeNvidiaChat,
  getNvidiaProviderStatus,
  NvidiaProviderUnavailableError,
  NvidiaRequestTooLargeError,
  NvidiaUpstreamError,
} from "@/lib/providers/nvidia";
import { getStoredNvidiaApiKey } from "@/lib/site-settings/store";
import { isTrustedMutationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

function jsonError(message: string, status: number, headers?: HeadersInit) {
  return Response.json({ message }, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view your conversations.", 401);

  try {
    const conversations = await listUserConversations(getDatabase(), session.user.id);
    return Response.json({ conversations }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not load the current user's conversations.");
    return jsonError("Conversations are temporarily unavailable.", 503);
  }
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to send a message.", 401);

  const originConfig = getServerConfig();
  if (!isTrustedMutationOrigin(request, originConfig)) {
    return jsonError("This request origin is not allowed.", 403);
  }

  let database: AppDatabase;
  try {
    database = getDatabase();
  } catch {
    return jsonError("The database is not configured on this server.", 503);
  }

  let providerEnv = process.env;
  if (getServerConfigStatus().ready) {
    try {
      const config = getServerConfig();
      const storedKey = await getStoredNvidiaApiKey(database, config.authSecret);
      if (storedKey) providerEnv = { ...process.env, NVIDIA_API_KEY: storedKey };
    } catch {
      // Keep the environment key available if encrypted settings cannot be read.
    }
  }

  const providerStatus = getNvidiaProviderStatus(providerEnv);
  if (!providerStatus.ready) {
    return jsonError(
      providerStatus.reason === "unsupported-model"
        ? "The configured NVIDIA model is not supported."
        : "The NVIDIA provider is not configured on this server.",
      503,
    );
  }

  if (request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    return jsonError("Send a JSON request body.", 415);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return jsonError("The request is too large.", 413);
    if (error instanceof InvalidJsonBodyError) return jsonError("The request body is not valid JSON.", 400);
    return jsonError("The request body could not be read.", 400);
  }

  const input = parseCreateConversationInput(body);
  if (!input) return jsonError("Provide a message of up to 12,000 characters and a valid conversation id.", 400);

  try {
    const requestLimit = await consumeConversationRequest(database, session.user.id);
    if (!requestLimit.allowed) {
      return jsonError(
        "You've sent too many messages. Try again shortly.",
        429,
        { "Retry-After": String(requestLimit.retryAfterSeconds) },
      );
    }

    const result = await createConversationTurn({
      database,
      userId: session.user.id,
      prompt: input.message,
      conversationId: input.conversationId,
      complete: (messages) => completeNvidiaChat(messages, fetch, providerEnv),
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ConversationNotFoundError) {
      return jsonError("Conversation not found.", 404);
    }
    if (error instanceof ConversationConflictError) {
      return jsonError(
        "Another message was saved while this reply was being generated. Your prompt was not saved; try sending it again.",
        409,
      );
    }
    if (error instanceof NvidiaRequestTooLargeError) {
      return jsonError("This conversation context is too large to send. Start a new conversation to continue.", 413);
    }
    if (error instanceof NvidiaProviderUnavailableError) {
      return jsonError("The NVIDIA provider is not configured on this server.", 503);
    }
    if (error instanceof NvidiaUpstreamError) {
      return jsonError("The NVIDIA provider could not complete this request.", 502);
    }
    console.error("Artex could not complete and persist a conversation turn.");
    return jsonError("The conversation request failed. Try again.", 500);
  }
}

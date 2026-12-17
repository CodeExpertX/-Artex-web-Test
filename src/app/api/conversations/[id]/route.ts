import { getCurrentSession } from "@/lib/auth/session";
import { deleteUserConversation, getUserConversation } from "@/lib/conversations/service";
import { getDatabase } from "@/lib/db";
import { getServerConfig } from "@/lib/env";
import { parseConversationCursor } from "@/lib/conversations/validation";
import { isTrustedMutationOrigin } from "@/lib/security/origin";

export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view this conversation.", 401);

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("Conversation not found.", 404);

  const cursor = parseConversationCursor(new URL(request.url).searchParams.get("before"));
  if (!cursor.valid) return jsonError("The conversation history cursor is invalid.", 400);

  try {
    const result = await getUserConversation(getDatabase(), session.user.id, id, cursor.beforeSequence);
    if (!result) return jsonError("Conversation not found.", 404);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not load a conversation for the current user.");
    return jsonError("Conversation is temporarily unavailable.", 503);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to delete this conversation.", 401);

  const config = getServerConfig();
  if (!isTrustedMutationOrigin(request, config)) {
    return jsonError("This request origin is not allowed.", 403);
  }

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("Conversation not found.", 404);

  try {
    const deleted = await deleteUserConversation(getDatabase(), session.user.id, id);
    if (!deleted) return jsonError("Conversation not found.", 404);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("Artex could not delete a conversation for the current user.");
    return jsonError("Conversation could not be deleted. Try again.", 503);
  }
}

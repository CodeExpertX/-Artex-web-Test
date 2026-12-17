export const MAX_MESSAGE_LENGTH = 12_000;
export const MAX_CONTEXT_MESSAGES = 20;
export const MAX_REQUEST_BYTES = 64_000;

export type CreateConversationInput = {
  conversationId?: string;
  message: string;
};

export function parseConversationCursor(value: string | null): { valid: true; beforeSequence?: number } | { valid: false } {
  if (value === null) return { valid: true };
  if (!/^[1-9]\d*$/.test(value)) return { valid: false };

  const beforeSequence = Number(value);
  if (!Number.isSafeInteger(beforeSequence) || beforeSequence > 2_147_483_647) {
    return { valid: false };
  }

  return { valid: true, beforeSequence };
}

export class RequestBodyTooLargeError extends Error {
  constructor() {
    super("Request body too large.");
    this.name = "RequestBodyTooLargeError";
  }
}

export class InvalidJsonBodyError extends Error {
  constructor() {
    super("Invalid JSON body.");
    this.name = "InvalidJsonBodyError";
  }
}

export function parseCreateConversationInput(value: unknown): CreateConversationInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const body = value as Record<string, unknown>;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LENGTH) return null;

  const conversationId = body.conversationId;
  if (conversationId !== undefined && (typeof conversationId !== "string" || !/^[0-9a-f-]{36}$/i.test(conversationId))) {
    return null;
  }

  return {
    message,
    ...(typeof conversationId === "string" ? { conversationId } : {}),
  };
}

export async function readJsonBody(request: Request, maxBytes = MAX_REQUEST_BYTES): Promise<unknown> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader && Number(lengthHeader) > maxBytes) throw new RequestBodyTooLargeError();
  if (!request.body) throw new InvalidJsonBodyError();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new RequestBodyTooLargeError();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new InvalidJsonBodyError();
  }
}

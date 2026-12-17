import { MAX_CONTEXT_MESSAGES } from "@/lib/conversations/validation";
import { readNvidiaModel } from "@/lib/providers/model-config";

export { getNvidiaProviderStatus, NVIDIA_MODELS } from "@/lib/providers/model-config";
export type { NvidiaModelId, NvidiaProviderStatus } from "@/lib/providers/model-config";

export type NvidiaChatMessage = { role: "user" | "assistant"; content: string };

const NVIDIA_CHAT_COMPLETIONS_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const MAX_PROVIDER_RESPONSE_BYTES = 256_000;
const MAX_PROVIDER_REQUEST_BYTES = 2_000_000;
const MAX_PROVIDER_MESSAGES = MAX_CONTEXT_MESSAGES + 1;
export const MAX_NVIDIA_OUTPUT_CHARACTERS = 32_000;

export class NvidiaProviderUnavailableError extends Error {
  constructor() {
    super("The NVIDIA provider is not configured or the selected model is unsupported.");
    this.name = "NvidiaProviderUnavailableError";
  }
}

export class NvidiaRequestTooLargeError extends Error {
  constructor() {
    super("The conversation context exceeds the provider request limit.");
    this.name = "NvidiaRequestTooLargeError";
  }
}

export class NvidiaUpstreamError extends Error {
  constructor() {
    super("The NVIDIA provider request failed.");
    this.name = "NvidiaUpstreamError";
  }
}

async function readLimitedText(response: Response, limitBytes: number) {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > limitBytes) {
    await response.body?.cancel();
    throw new NvidiaUpstreamError();
  }

  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    byteLength += value.byteLength;
    if (byteLength > limitBytes) {
      await reader.cancel();
      throw new NvidiaUpstreamError();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function completeNvidiaChat(
  messages: NvidiaChatMessage[],
  fetcher: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
) {
  const apiKey = env.NVIDIA_API_KEY?.trim();
  const { model, supported } = readNvidiaModel(env);
  if (!apiKey || !supported) throw new NvidiaProviderUnavailableError();
  if (
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > MAX_PROVIDER_MESSAGES ||
    messages.some((message) =>
      !message ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string" ||
      !message.content.trim() ||
      message.content.length > MAX_NVIDIA_OUTPUT_CHARACTERS
    )
  ) {
    throw new NvidiaRequestTooLargeError();
  }

  const requestBody = JSON.stringify({
    model,
    messages,
    max_tokens: 1024,
    temperature: 0.2,
    stream: false,
  });
  if (new TextEncoder().encode(requestBody).byteLength > MAX_PROVIDER_REQUEST_BYTES) {
    throw new NvidiaRequestTooLargeError();
  }

  let response: Response;
  try {
    response = await fetcher(NVIDIA_CHAT_COMPLETIONS_URL, {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: requestBody,
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new NvidiaUpstreamError();
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new NvidiaUpstreamError();
  }

  try {
    const text = await readLimitedText(response, MAX_PROVIDER_RESPONSE_BYTES);
    const payload: unknown = JSON.parse(text);
    if (!payload || typeof payload !== "object" || !("choices" in payload)) {
      throw new NvidiaUpstreamError();
    }

    const choices = payload.choices;
    if (!Array.isArray(choices) || !choices.length) throw new NvidiaUpstreamError();
    const choice = choices[0];
    if (!choice || typeof choice !== "object" || !("message" in choice)) {
      throw new NvidiaUpstreamError();
    }
    const message = choice.message;
    if (!message || typeof message !== "object" || !("content" in message)) {
      throw new NvidiaUpstreamError();
    }
    const content = message.content;
    if (typeof content !== "string") throw new NvidiaUpstreamError();
    const normalizedContent = content.trim();
    if (!normalizedContent || normalizedContent.length > MAX_NVIDIA_OUTPUT_CHARACTERS) {
      throw new NvidiaUpstreamError();
    }

    return { content: normalizedContent, model };
  } catch {
    throw new NvidiaUpstreamError();
  }
}

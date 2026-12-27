import { beforeEach, describe, expect, it, vi } from "vitest";

const testDoubles = vi.hoisted(() => {
  class ConversationNotFoundError extends Error {
    constructor() {
      super("Conversation not found.");
      this.name = "ConversationNotFoundError";
    }
  }

  class ConversationConflictError extends Error {}
  class NvidiaProviderUnavailableError extends Error {}
  class NvidiaRequestTooLargeError extends Error {}
  class NvidiaUpstreamError extends Error {}
  const database = { testDatabase: true };

  return {
    ConversationNotFoundError,
    ConversationConflictError,
    NvidiaProviderUnavailableError,
    NvidiaRequestTooLargeError,
    NvidiaUpstreamError,
    database,
    getCurrentSession: vi.fn(),
    consumeConversationRequest: vi.fn(),
    createConversationTurn: vi.fn(),
    deleteUserConversation: vi.fn(),
    getUserConversation: vi.fn(),
    getDatabase: vi.fn(() => database),
    getNvidiaProviderStatus: vi.fn(),
    getServerConfig: vi.fn(),
    getServerConfigStatus: vi.fn(),
    getStoredNvidiaApiKey: vi.fn(),
    completeNvidiaChat: vi.fn(),
    isTrustedMutationOrigin: vi.fn(),
    listUserConversations: vi.fn(),
  };
});

vi.mock("@/lib/auth/session", () => ({ getCurrentSession: testDoubles.getCurrentSession }));
vi.mock("@/lib/conversations/rate-limit", () => ({ consumeConversationRequest: testDoubles.consumeConversationRequest }));
vi.mock("@/lib/conversations/service", () => ({
  ConversationConflictError: testDoubles.ConversationConflictError,
  ConversationNotFoundError: testDoubles.ConversationNotFoundError,
  createConversationTurn: testDoubles.createConversationTurn,
  deleteUserConversation: testDoubles.deleteUserConversation,
  getUserConversation: testDoubles.getUserConversation,
  listUserConversations: testDoubles.listUserConversations,
}));
vi.mock("@/lib/db", () => ({ getDatabase: testDoubles.getDatabase }));
vi.mock("@/lib/env", () => ({
  getServerConfig: testDoubles.getServerConfig,
  getServerConfigStatus: testDoubles.getServerConfigStatus,
}));
vi.mock("@/lib/providers/nvidia", () => ({
  completeNvidiaChat: testDoubles.completeNvidiaChat,
  getNvidiaProviderStatus: testDoubles.getNvidiaProviderStatus,
  NvidiaProviderUnavailableError: testDoubles.NvidiaProviderUnavailableError,
  NvidiaRequestTooLargeError: testDoubles.NvidiaRequestTooLargeError,
  NvidiaUpstreamError: testDoubles.NvidiaUpstreamError,
}));
vi.mock("@/lib/security/origin", () => ({ isTrustedMutationOrigin: testDoubles.isTrustedMutationOrigin }));
vi.mock("@/lib/site-settings/store", () => ({ getStoredNvidiaApiKey: testDoubles.getStoredNvidiaApiKey }));

import { GET as listConversations, POST as createConversation } from "@/app/api/conversations/route";
import {
  DELETE as removeConversation,
  GET as getConversation,
} from "@/app/api/conversations/[id]/route";

const ownerId = "session-owner";
const conversationId = "123e4567-e89b-12d3-a456-426614174000";
const trustedOrigin = "https://artex.example.test";
const ownerSession = { user: { id: ownerId } };
const serverConfig = {
  databaseUrl: "postgresql://db.example.test/artex",
  authSecret: "a-test-secret-that-is-at-least-thirty-two-characters-long",
  authBaseUrl: trustedOrigin,
  trustedOrigins: [],
  trustedProxies: [],
};
const successfulTurn = {
  conversation: {
    id: conversationId,
    title: "Hello",
    createdAt: new Date("2026-12-16T00:00:00.000Z"),
    updatedAt: new Date("2026-12-16T00:00:01.000Z"),
  },
  messages: [
    { id: "message-user", role: "user", content: "Hello", model: null, createdAt: new Date() },
    { id: "message-assistant", role: "assistant", content: "Hi there", model: "meta/llama-3.3-70b-instruct", createdAt: new Date() },
  ],
};

function jsonRequest(path: string, body: unknown, origin = trustedOrigin) {
  return new Request(`https://artex.example.test${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}

describe("conversation route boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    testDoubles.getCurrentSession.mockResolvedValue(ownerSession);
    testDoubles.consumeConversationRequest.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    testDoubles.createConversationTurn.mockResolvedValue(successfulTurn);
    testDoubles.deleteUserConversation.mockResolvedValue(true);
    testDoubles.getUserConversation.mockResolvedValue(null);
    testDoubles.getDatabase.mockReturnValue(testDoubles.database);
    testDoubles.getNvidiaProviderStatus.mockReturnValue({ ready: true });
    testDoubles.getServerConfig.mockReturnValue(serverConfig);
    testDoubles.getServerConfigStatus.mockReturnValue({ ready: false });
    testDoubles.getStoredNvidiaApiKey.mockResolvedValue(null);
    testDoubles.completeNvidiaChat.mockResolvedValue({ content: "Hi there", model: "meta/llama-3.3-70b-instruct" });
    testDoubles.isTrustedMutationOrigin.mockReturnValue(true);
    testDoubles.listUserConversations.mockResolvedValue([]);
  });

  it("requires a session before reading or mutating conversations", async () => {
    testDoubles.getCurrentSession.mockResolvedValue(null);
    const unauthorizedPost = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));
    const unauthorizedList = await listConversations();
    const unauthorizedRead = await getConversation(
      new Request(`https://artex.example.test/api/conversations/${conversationId}`),
      { params: Promise.resolve({ id: conversationId }) },
    );
    const unauthorizedDelete = await removeConversation(
      new Request(`https://artex.example.test/api/conversations/${conversationId}`, {
        method: "DELETE",
        headers: { origin: trustedOrigin },
      }),
      { params: Promise.resolve({ id: conversationId }) },
    );

    expect([unauthorizedPost.status, unauthorizedList.status, unauthorizedRead.status, unauthorizedDelete.status])
      .toEqual([401, 401, 401, 401]);
    expect(testDoubles.getDatabase).not.toHaveBeenCalled();
    expect(testDoubles.createConversationTurn).not.toHaveBeenCalled();
    expect(testDoubles.getUserConversation).not.toHaveBeenCalled();
    expect(testDoubles.deleteUserConversation).not.toHaveBeenCalled();
  });

  it("rejects cross-origin message submissions before provider or persistence work", async () => {
    testDoubles.isTrustedMutationOrigin.mockReturnValue(false);
    const response = await createConversation(jsonRequest(
      "/api/conversations",
      { message: "Hello" },
      "https://attacker.invalid",
    ));

    expect(response.status).toBe(403);
    expect(testDoubles.getNvidiaProviderStatus).not.toHaveBeenCalled();
    expect(testDoubles.consumeConversationRequest).not.toHaveBeenCalled();
    expect(testDoubles.createConversationTurn).not.toHaveBeenCalled();
  });

  it("requires a ready server-side NVIDIA provider before accepting a send", async () => {
    testDoubles.getNvidiaProviderStatus.mockReturnValue({ ready: false, reason: "missing-api-key" });
    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));

    expect(response.status).toBe(503);
    expect(testDoubles.consumeConversationRequest).not.toHaveBeenCalled();
    expect(testDoubles.createConversationTurn).not.toHaveBeenCalled();
  });

  it("uses the encrypted dashboard key for NVIDIA requests without exposing it", async () => {
    const savedApiKey = "nvapi-server-only-test-value";
    const messages = [{ role: "user" as const, content: "Hello" }];
    testDoubles.getServerConfigStatus.mockReturnValue({ ready: true });
    testDoubles.getStoredNvidiaApiKey.mockResolvedValue(savedApiKey);

    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));

    expect(response.status).toBe(200);
    expect(testDoubles.getNvidiaProviderStatus).toHaveBeenCalledWith(
      expect.objectContaining({ NVIDIA_API_KEY: savedApiKey }),
    );
    const turnOptions = testDoubles.createConversationTurn.mock.calls[0]?.[0] as {
      complete: (input: typeof messages) => Promise<unknown>;
    };
    await turnOptions.complete(messages);
    expect(testDoubles.completeNvidiaChat).toHaveBeenCalledWith(
      messages,
      fetch,
      expect.objectContaining({ NVIDIA_API_KEY: savedApiKey }),
    );
    expect(JSON.stringify(await response.json())).not.toContain(savedApiKey);
  });

  it("bounds request bodies and strips client-supplied ownership and provider fields", async () => {
    const oversized = jsonRequest("/api/conversations", {
      message: "Hello",
      unexpected: "x".repeat(70_000),
    });
    const tooLargeResponse = await createConversation(oversized);
    expect(tooLargeResponse.status).toBe(413);
    expect(testDoubles.consumeConversationRequest).not.toHaveBeenCalled();

    const response = await createConversation(jsonRequest("/api/conversations", {
      message: "  Hello  ",
      conversationId,
      userId: "attacker-selected-owner",
      providerUrl: "https://attacker.invalid",
      model: "attacker/model",
    }));

    expect(response.status).toBe(200);
    expect(testDoubles.createConversationTurn).toHaveBeenCalledWith(expect.objectContaining({
      database: testDoubles.database,
      userId: ownerId,
      prompt: "Hello",
      conversationId,
      complete: expect.any(Function),
    }));
    expect(await response.json()).not.toHaveProperty("userId");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("maps oversized saved context to a safe client error", async () => {
    testDoubles.createConversationTurn.mockRejectedValue(new testDoubles.NvidiaRequestTooLargeError());
    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));

    expect(response.status).toBe(413);
    expect((await response.json()).message).toContain("Start a new conversation");
  });

  it("returns a retryable conflict when another message wins the conversation race", async () => {
    testDoubles.createConversationTurn.mockRejectedValue(new testDoubles.ConversationConflictError());
    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));

    expect(response.status).toBe(409);
    expect((await response.json()).message).toContain("Your prompt was not saved");
  });

  it("sanitizes NVIDIA failures rather than returning provider details", async () => {
    testDoubles.createConversationTurn.mockRejectedValue(
      new testDoubles.NvidiaUpstreamError("sensitive provider response text"),
    );
    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));
    const body = await response.json() as { message: string };

    expect(response.status).toBe(502);
    expect(body.message).toBe("The NVIDIA provider could not complete this request.");
    expect(JSON.stringify(body)).not.toContain("sensitive provider response text");
  });

  it("applies the per-user rate limit and returns the actual retry interval", async () => {
    testDoubles.consumeConversationRequest.mockResolvedValue({ allowed: false, retryAfterSeconds: 17 });
    const response = await createConversation(jsonRequest("/api/conversations", { message: "Hello" }));

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("17");
    expect(testDoubles.consumeConversationRequest).toHaveBeenCalledWith(testDoubles.database, ownerId);
    expect(testDoubles.createConversationTurn).not.toHaveBeenCalled();
  });

  it("scopes history reads to the session owner and accepts only validated page cursors", async () => {
    testDoubles.getUserConversation.mockResolvedValue({
      conversation: { id: conversationId, title: "A private history" },
      messages: [{ id: "message-51", role: "assistant", content: "Hello", model: null, createdAt: new Date() }],
      hasMore: true,
      nextCursor: 51,
    });
    const invalidCursorResponse = await getConversation(
      new Request(`https://artex.example.test/api/conversations/${conversationId}?before=0`),
      { params: Promise.resolve({ id: conversationId }) },
    );
    expect(invalidCursorResponse.status).toBe(400);
    expect(testDoubles.getUserConversation).not.toHaveBeenCalled();

    const response = await getConversation(
      new Request(`https://artex.example.test/api/conversations/${conversationId}?before=52`),
      { params: Promise.resolve({ id: conversationId }) },
    );
    expect(response.status).toBe(200);
    expect(testDoubles.getUserConversation).toHaveBeenCalledWith(
      testDoubles.database,
      ownerId,
      conversationId,
      52,
    );
    expect(await response.json()).toMatchObject({ hasMore: true, nextCursor: 51 });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns not-found for history the owner does not possess", async () => {
    const response = await getConversation(
      new Request(`https://artex.example.test/api/conversations/${conversationId}`),
      { params: Promise.resolve({ id: conversationId }) },
    );

    expect(response.status).toBe(404);
    expect(testDoubles.getUserConversation).toHaveBeenCalledWith(
      testDoubles.database,
      ownerId,
      conversationId,
      undefined,
    );
  });

  it("checks origin and derives deletion ownership from the session", async () => {
    const request = new Request(`https://artex.example.test/api/conversations/${conversationId}`, {
      method: "DELETE",
      headers: { origin: trustedOrigin },
    });
    const response = await removeConversation(request, { params: Promise.resolve({ id: conversationId }) });

    expect(response.status).toBe(204);
    expect(testDoubles.isTrustedMutationOrigin).toHaveBeenCalledWith(request, serverConfig);
    expect(testDoubles.deleteUserConversation).toHaveBeenCalledWith(
      testDoubles.database,
      ownerId,
      conversationId,
    );
  });
});

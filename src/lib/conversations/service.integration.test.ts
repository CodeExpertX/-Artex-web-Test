import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import {
  applicationSchema,
  conversation as conversationTable,
  message as messageTable,
  rateLimit,
  user as userTable,
} from "@/lib/db/schema";
import { consumeConversationRequest } from "@/lib/conversations/rate-limit";
import {
  CONVERSATION_MESSAGES_PAGE_SIZE,
  ConversationConflictError,
  ConversationNotFoundError,
  createConversationTurn,
  deleteUserConversation,
  getUserConversation,
  listUserConversations,
} from "@/lib/conversations/service";
import type { NvidiaChatMessage } from "@/lib/providers/nvidia";

const client = new PGlite();
let database: ReturnType<typeof drizzlePglite>;
const typedDatabase = () => database as unknown as AppDatabase;

describe("user-owned conversation persistence", () => {
  beforeAll(async () => {
    database = drizzlePglite(client, { schema: applicationSchema });
    await migrate(database, { migrationsFolder: "./drizzle" });
    await database.insert(userTable).values([
      { id: "owner-a", name: "Owner A", email: "owner-a@example.test" },
      { id: "owner-b", name: "Owner B", email: "owner-b@example.test" },
    ]);
  }, 30_000);

  afterAll(async () => {
    await client.close();
  });

  it("persists only successful turns and scopes all reads/writes to the owner", async () => {
    const complete = vi.fn(async (messages: NvidiaChatMessage[]) => {
      expect(messages.at(-1)).toEqual({ role: "user", content: "First question" });
      return { content: "First answer", model: "meta/llama-3.3-70b-instruct" };
    });

    const first = await createConversationTurn({
      database: typedDatabase(),
      userId: "owner-a",
      prompt: "First question",
      complete,
    });

    expect(first.conversation.title).toBe("First question");
    expect(first.messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "user", content: "First question" },
      { role: "assistant", content: "First answer" },
    ]);
    expect(await getUserConversation(typedDatabase(), "owner-b", first.conversation.id)).toBeNull();
    expect(await listUserConversations(typedDatabase(), "owner-b")).toEqual([]);

    const nextMessages: NvidiaChatMessage[][] = [];
    const second = await createConversationTurn({
      database: typedDatabase(),
      userId: "owner-a",
      prompt: "Follow-up",
      conversationId: first.conversation.id,
      complete: async (messages) => {
        nextMessages.push(messages);
        return { content: "Second answer", model: "meta/llama-3.3-70b-instruct" };
      },
    });

    expect(nextMessages[0]).toEqual([
      { role: "user", content: "First question" },
      { role: "assistant", content: "First answer" },
      { role: "user", content: "Follow-up" },
    ]);
    expect(second.conversation.id).toBe(first.conversation.id);
    expect(second.conversation.createdAt).toEqual(first.conversation.createdAt);
    const storedConversation = await getUserConversation(typedDatabase(), "owner-a", first.conversation.id);
    expect(storedConversation?.messages.map(({ role, content }) => ({ role, content }))).toEqual([
      { role: "user", content: "First question" },
      { role: "assistant", content: "First answer" },
      { role: "user", content: "Follow-up" },
      { role: "assistant", content: "Second answer" },
    ]);

    const forbiddenCompletion = vi.fn(async () => ({ content: "Should not run", model: "model" }));
    await expect(createConversationTurn({
      database: typedDatabase(),
      userId: "owner-b",
      prompt: "Try to access another user's conversation",
      conversationId: first.conversation.id,
      complete: forbiddenCompletion,
    })).rejects.toBeInstanceOf(ConversationNotFoundError);
    expect(forbiddenCompletion).not.toHaveBeenCalled();

    expect(await deleteUserConversation(typedDatabase(), "owner-b", first.conversation.id)).toBe(false);
    expect(await deleteUserConversation(typedDatabase(), "owner-a", first.conversation.id)).toBe(true);
    expect(await getUserConversation(typedDatabase(), "owner-a", first.conversation.id)).toBeNull();
    expect(await database.select().from(messageTable).where(eq(messageTable.conversationId, first.conversation.id))).toEqual([]);
  });

  it("rejects a turn if another request changes the conversation during generation", async () => {
    const initial = await createConversationTurn({
      database: typedDatabase(),
      userId: "owner-a",
      prompt: "Initial question",
      complete: async () => ({ content: "Initial answer", model: "test-model" }),
    });

    const staleCompletion = vi.fn(async () => {
      await createConversationTurn({
        database: typedDatabase(),
        userId: "owner-a",
        prompt: "Concurrent question",
        conversationId: initial.conversation.id,
        complete: async () => ({ content: "Concurrent answer", model: "test-model" }),
      });
      return { content: "Stale answer", model: "test-model" };
    });

    await expect(createConversationTurn({
      database: typedDatabase(),
      userId: "owner-a",
      prompt: "Stale question",
      conversationId: initial.conversation.id,
      complete: staleCompletion,
    })).rejects.toBeInstanceOf(ConversationConflictError);
    expect(staleCompletion).toHaveBeenCalledOnce();

    const stored = await getUserConversation(typedDatabase(), "owner-a", initial.conversation.id);
    expect(stored?.messages.map(({ content }) => content)).toEqual([
      "Initial question",
      "Initial answer",
      "Concurrent question",
      "Concurrent answer",
    ]);
  });

  it("does not persist a prompt when the provider fails", async () => {
    await expect(createConversationTurn({
      database: typedDatabase(),
      userId: "owner-b",
      prompt: "Do not retain this failed prompt",
      complete: async () => { throw new Error("provider failure"); },
    })).rejects.toThrow("provider failure");

    expect(await listUserConversations(typedDatabase(), "owner-b")).toEqual([]);
  });

  it("limits conversation sends per user and starts a new fixed window after sixty seconds", async () => {
    const userId = "rate-limit-owner";
    const start = 1_800_000_000_000;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(await consumeConversationRequest(typedDatabase(), userId, start + attempt))
        .toEqual({ allowed: true, retryAfterSeconds: 0 });
    }
    expect(await consumeConversationRequest(typedDatabase(), userId, start + 10))
      .toEqual({ allowed: false, retryAfterSeconds: 60 });
    expect(await consumeConversationRequest(typedDatabase(), userId, start + 59_001))
      .toEqual({ allowed: false, retryAfterSeconds: 1 });
    expect(await consumeConversationRequest(typedDatabase(), userId, start + 60_001))
      .toEqual({ allowed: true, retryAfterSeconds: 0 });

    const rows = await database.select().from(rateLimit).where(eq(rateLimit.key, `artex:conversation:${userId}`));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.count).toBe(1);
  });

  it("returns bounded chronological pages for history retained until deletion", async () => {
    const conversationId = "123e4567-e89b-12d3-a456-426614174111";
    const createdAt = new Date("2026-12-16T00:00:00.000Z");
    await database.insert(conversationTable).values({
      id: conversationId,
      userId: "owner-a",
      title: "A long conversation",
      createdAt,
      updatedAt: createdAt,
    });
    await database.insert(messageTable).values(Array.from({ length: 123 }, (_, index) => ({
      id: `history-message-${index + 1}`,
      conversationId,
      userId: "owner-a",
      role: index % 2 === 0 ? "user" as const : "assistant" as const,
      content: `Message ${index + 1}`,
      model: index % 2 === 0 ? null : "test-model",
      sequence: index + 1,
      createdAt,
    })));

    const latestPage = await getUserConversation(typedDatabase(), "owner-a", conversationId);
    expect(latestPage?.messages).toHaveLength(CONVERSATION_MESSAGES_PAGE_SIZE);
    expect(latestPage?.messages[0]?.content).toBe("Message 74");
    expect(latestPage?.messages.at(-1)?.content).toBe("Message 123");
    expect(latestPage).toMatchObject({ hasMore: true, nextCursor: 74 });
    if (!latestPage || latestPage.nextCursor === null) throw new Error("Expected an older history cursor.");

    const middlePage = await getUserConversation(
      typedDatabase(),
      "owner-a",
      conversationId,
      latestPage.nextCursor,
    );
    expect(middlePage?.messages[0]?.content).toBe("Message 24");
    expect(middlePage?.messages.at(-1)?.content).toBe("Message 73");
    expect(middlePage).toMatchObject({ hasMore: true, nextCursor: 24 });
    if (!middlePage || middlePage.nextCursor === null) throw new Error("Expected another older history cursor.");

    const earliestPage = await getUserConversation(
      typedDatabase(),
      "owner-a",
      conversationId,
      middlePage.nextCursor,
    );
    expect(earliestPage?.messages.map(({ content }) => content)).toEqual(
      Array.from({ length: 23 }, (_, index) => `Message ${index + 1}`),
    );
    expect(earliestPage).toMatchObject({ hasMore: false, nextCursor: null });
    if (!earliestPage) throw new Error("Expected an earliest history page.");
    expect([
      ...earliestPage.messages,
      ...middlePage.messages,
      ...latestPage.messages,
    ].map(({ content }) => content)).toEqual(
      Array.from({ length: 123 }, (_, index) => `Message ${index + 1}`),
    );
  });

  it("deletes the conversation owner cascade rather than orphaning messages", async () => {
    const result = await createConversationTurn({
      database: typedDatabase(),
      userId: "owner-b",
      prompt: "A short-lived private conversation",
      complete: async () => ({ content: "Answer", model: "meta/llama-3.3-70b-instruct" }),
    });

    await database.delete(conversationTable).where(eq(conversationTable.id, result.conversation.id));
    expect(await database.select().from(messageTable).where(eq(messageTable.conversationId, result.conversation.id))).toEqual([]);
  });
});

import { randomUUID } from "node:crypto";
import { and, desc, eq, lt, max } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import { conversation, message } from "@/lib/db/schema";
import { MAX_CONTEXT_MESSAGES } from "@/lib/conversations/validation";
import { completeNvidiaChat } from "@/lib/providers/nvidia";
import type { NvidiaChatMessage } from "@/lib/providers/nvidia";

export const CONVERSATION_MESSAGES_PAGE_SIZE = 50;

export class ConversationNotFoundError extends Error {
  constructor() {
    super("Conversation not found.");
    this.name = "ConversationNotFoundError";
  }
}

export class ConversationConflictError extends Error {
  constructor() {
    super("The conversation changed while this reply was being generated.");
    this.name = "ConversationConflictError";
  }
}

function titleFromMessage(content: string) {
  const firstLine = content.split(/\r?\n/, 1)[0]?.replace(/\s+/g, " ").trim() || "New conversation";
  return firstLine.length <= 80 ? firstLine : `${firstLine.slice(0, 77).trimEnd()}…`;
}

export async function listUserConversations(database: AppDatabase, userId: string) {
  return database
    .select({
      id: conversation.id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    })
    .from(conversation)
    .where(eq(conversation.userId, userId))
    .orderBy(desc(conversation.updatedAt))
    .limit(50);
}

export async function getUserConversation(
  database: AppDatabase,
  userId: string,
  conversationId: string,
  beforeSequence?: number,
) {
  const [ownedConversation] = await database
    .select({
      id: conversation.id,
      title: conversation.title,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    })
    .from(conversation)
    .where(and(eq(conversation.id, conversationId), eq(conversation.userId, userId)))
    .limit(1);

  if (!ownedConversation) return null;

  const messageFilters = [
    eq(message.conversationId, conversationId),
    eq(message.userId, userId),
  ];
  if (beforeSequence !== undefined) messageFilters.push(lt(message.sequence, beforeSequence));

  const rows = await database
    .select({
      id: message.id,
      role: message.role,
      content: message.content,
      model: message.model,
      createdAt: message.createdAt,
      sequence: message.sequence,
    })
    .from(message)
    .where(and(...messageFilters))
    .orderBy(desc(message.sequence))
    .limit(CONVERSATION_MESSAGES_PAGE_SIZE + 1);

  const hasMore = rows.length > CONVERSATION_MESSAGES_PAGE_SIZE;
  const page = rows.slice(0, CONVERSATION_MESSAGES_PAGE_SIZE).reverse();
  const nextCursor = hasMore ? page[0]?.sequence ?? null : null;
  const messages = page.map((item) => ({
    id: item.id,
    role: item.role,
    content: item.content,
    model: item.model,
    createdAt: item.createdAt,
  }));

  return { conversation: ownedConversation, messages, hasMore, nextCursor };
}

export async function deleteUserConversation(database: AppDatabase, userId: string, conversationId: string) {
  const [deleted] = await database
    .delete(conversation)
    .where(and(eq(conversation.id, conversationId), eq(conversation.userId, userId)))
    .returning({ id: conversation.id });

  return Boolean(deleted);
}

export async function createConversationTurn({
  database,
  userId,
  prompt,
  conversationId: requestedConversationId,
  complete = completeNvidiaChat,
}: {
  database: AppDatabase;
  userId: string;
  prompt: string;
  conversationId?: string;
  complete?: (messages: NvidiaChatMessage[]) => Promise<{ content: string; model: string }>;
}) {
  const isNewConversation = !requestedConversationId;
  const conversationId = requestedConversationId ?? randomUUID();
  let title: string;
  let conversationCreatedAt = new Date();
  let history: NvidiaChatMessage[] = [];
  let baseSequence = 0;

  if (isNewConversation) {
    title = titleFromMessage(prompt);
  } else {
    const [ownedConversation] = await database
      .select({ id: conversation.id, title: conversation.title, createdAt: conversation.createdAt })
      .from(conversation)
      .where(and(eq(conversation.id, conversationId), eq(conversation.userId, userId)))
      .limit(1);
    if (!ownedConversation) throw new ConversationNotFoundError();
    title = ownedConversation.title;
    conversationCreatedAt = ownedConversation.createdAt;

    const recentMessages = await database
      .select({ role: message.role, content: message.content, sequence: message.sequence })
      .from(message)
      .where(and(eq(message.conversationId, conversationId), eq(message.userId, userId)))
      .orderBy(desc(message.sequence))
      .limit(MAX_CONTEXT_MESSAGES);
    baseSequence = recentMessages[0]?.sequence ?? 0;
    history = recentMessages.reverse().map(({ role, content }) => ({ role, content }));
  }

  const completion = await complete([...history, { role: "user", content: prompt }]);
  let userMessage: {
    id: string;
    conversationId: string;
    userId: string;
    role: "user";
    content: string;
    model: null;
    sequence: number;
    createdAt: Date;
  };
  let assistantMessage: {
    id: string;
    conversationId: string;
    userId: string;
    role: "assistant";
    content: string;
    model: string;
    sequence: number;
    createdAt: Date;
  };
  let updatedAt: Date;

  await database.transaction(async (transaction) => {
    const now = new Date();
    let firstSequence = 1;

    if (isNewConversation) {
      conversationCreatedAt = now;
      await transaction.insert(conversation).values({
        id: conversationId,
        userId,
        title,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const [stillOwned] = await transaction
        .select({ id: conversation.id })
        .from(conversation)
        .where(and(eq(conversation.id, conversationId), eq(conversation.userId, userId)))
        .limit(1)
        .for("update");
      if (!stillOwned) throw new ConversationNotFoundError();

      const [latest] = await transaction
        .select({ sequence: max(message.sequence) })
        .from(message)
        .where(and(eq(message.conversationId, conversationId), eq(message.userId, userId)));
      const latestSequence = latest?.sequence ?? 0;
      if (latestSequence !== baseSequence) throw new ConversationConflictError();
      firstSequence = latestSequence + 1;

      await transaction
        .update(conversation)
        .set({ updatedAt: now })
        .where(and(eq(conversation.id, conversationId), eq(conversation.userId, userId)));
    }

    updatedAt = now;
    userMessage = {
      id: randomUUID(),
      conversationId,
      userId,
      role: "user",
      content: prompt,
      model: null,
      sequence: firstSequence,
      createdAt: now,
    };
    assistantMessage = {
      id: randomUUID(),
      conversationId,
      userId,
      role: "assistant",
      content: completion.content,
      model: completion.model,
      sequence: firstSequence + 1,
      createdAt: now,
    };

    await transaction.insert(message).values([userMessage, assistantMessage]);
  });

  return {
    conversation: { id: conversationId, title, createdAt: conversationCreatedAt, updatedAt: updatedAt! },
    messages: [userMessage!, assistantMessage!].map(({ id, role, content, model, createdAt }) => ({
      id,
      role,
      content,
      model,
      createdAt,
    })),
  };
}

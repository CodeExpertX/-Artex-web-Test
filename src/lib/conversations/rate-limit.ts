import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";

const REQUESTS_PER_MINUTE = 10;
const WINDOW_MS = 60_000;

export type ConversationRequestLimit = {
  allowed: boolean;
  retryAfterSeconds: number;
};

export async function consumeConversationRequest(
  database: AppDatabase,
  userId: string,
  now = Date.now(),
): Promise<ConversationRequestLimit> {
  const [result] = await database
    .insert(rateLimit)
    .values({
      id: randomUUID(),
      key: `artex:conversation:${userId}`,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} <= ${now - WINDOW_MS} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${rateLimit.lastRequest} <= ${now - WINDOW_MS} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count, lastRequest: rateLimit.lastRequest });

  const count = result?.count ?? REQUESTS_PER_MINUTE + 1;
  if (count <= REQUESTS_PER_MINUTE) return { allowed: true, retryAfterSeconds: 0 };

  const windowStartedAt = result?.lastRequest ?? now;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStartedAt + WINDOW_MS - now) / 1000));
  return { allowed: false, retryAfterSeconds };
}

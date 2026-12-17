import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";

const REQUESTS_PER_MINUTE = 10;
const WINDOW_MS = 60_000;

export async function consumeConversationRequest(database: AppDatabase, userId: string, now = Date.now()) {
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
    .returning({ count: rateLimit.count });

  return (result?.count ?? REQUESTS_PER_MINUTE + 1) <= REQUESTS_PER_MINUTE;
}

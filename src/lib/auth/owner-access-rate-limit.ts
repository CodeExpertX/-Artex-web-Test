import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";

const OWNER_ACCESS_RATE_LIMIT_KEY = "owner-access-code";
const WINDOW_MILLISECONDS = 60_000;
const MAX_ATTEMPTS_PER_WINDOW = 5;

export async function consumeOwnerAccessAttempt(database: AppDatabase, now = Date.now()) {
  const windowElapsed = sql`${now} - ${rateLimit.lastRequest} >= ${WINDOW_MILLISECONDS}`;
  const [record] = await database
    .insert(rateLimit)
    .values({
      id: randomUUID(),
      key: OWNER_ACCESS_RATE_LIMIT_KEY,
      count: 1,
      lastRequest: now,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${windowElapsed} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${windowElapsed} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
      },
    })
    .returning({ count: rateLimit.count, lastRequest: rateLimit.lastRequest });

  if (!record) throw new Error("Owner access rate limit could not be checked.");
  const retryAfterSeconds = Math.max(1, Math.ceil((record.lastRequest + WINDOW_MILLISECONDS - now) / 1000));
  return {
    allowed: record.count <= MAX_ATTEMPTS_PER_WINDOW,
    retryAfterSeconds,
  };
}

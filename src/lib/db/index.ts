import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { applicationSchema } from "@/lib/db/schema";
import { getServerConfig } from "@/lib/env";

export type AppDatabase = NodePgDatabase<typeof applicationSchema>;

type DatabaseGlobals = typeof globalThis & {
  artexPostgresPool?: Pool;
  artexDrizzleDatabase?: AppDatabase;
};

const globalForDatabase = globalThis as DatabaseGlobals;

export function getDatabase(): AppDatabase {
  if (globalForDatabase.artexDrizzleDatabase) return globalForDatabase.artexDrizzleDatabase;

  const config = getServerConfig();
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    maxLifetimeSeconds: 60 * 30,
    ...(process.env.NODE_ENV === "production"
      ? { ssl: { rejectUnauthorized: true } }
      : {}),
  });

  pool.on("error", () => {
    console.error("An idle PostgreSQL connection reported an error.");
  });

  const database = drizzle(pool, { schema: applicationSchema });
  globalForDatabase.artexPostgresPool = pool;
  globalForDatabase.artexDrizzleDatabase = database;
  return database;
}

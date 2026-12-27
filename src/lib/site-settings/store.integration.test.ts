import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { AppDatabase } from "@/lib/db";
import { applicationSchema, siteSetting } from "@/lib/db/schema";
import {
  deleteSiteSetting,
  getGlobalSiteTheme,
  getStoredNvidiaApiKey,
  setEncryptedSetting,
  NVIDIA_API_KEY_SETTING,
  SITE_THEME_SETTING,
} from "@/lib/site-settings/store";

const client = new PGlite();
const database = drizzlePglite(client, { schema: applicationSchema });
const typedDatabase = () => database as unknown as AppDatabase;
const secret = "integration-test-settings-secret-that-is-long-enough";

describe("site setting persistence", () => {
  beforeAll(async () => {
    await migrate(database, { migrationsFolder: "./drizzle" });
  }, 30_000);

  afterAll(async () => {
    await client.close();
  });

  it("stores the NVIDIA key encrypted and retrieves it only through the server helper", async () => {
    const apiKey = "nvapi-a-private-test-key";
    await setEncryptedSetting(typedDatabase(), NVIDIA_API_KEY_SETTING, apiKey, secret);

    const [row] = await database.select().from(siteSetting).where(eq(siteSetting.key, NVIDIA_API_KEY_SETTING));
    expect(row?.value).not.toContain(apiKey);
    expect(await getStoredNvidiaApiKey(typedDatabase(), secret)).toBe(apiKey);
    await expect(getStoredNvidiaApiKey(typedDatabase(), `${secret}-wrong`)).rejects.toThrow();

    await deleteSiteSetting(typedDatabase(), NVIDIA_API_KEY_SETTING);
    expect(await getStoredNvidiaApiKey(typedDatabase(), secret)).toBeNull();
  });

  it("stores and removes the global theme setting", async () => {
    await setEncryptedSetting(typedDatabase(), SITE_THEME_SETTING, "light", secret);
    expect(await getGlobalSiteTheme(typedDatabase(), secret)).toBe("light");

    await setEncryptedSetting(typedDatabase(), SITE_THEME_SETTING, "dark", secret);
    expect(await getGlobalSiteTheme(typedDatabase(), secret)).toBe("dark");

    await deleteSiteSetting(typedDatabase(), SITE_THEME_SETTING);
    expect(await getGlobalSiteTheme(typedDatabase(), secret)).toBeNull();
  });
});

import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/lib/db";
import { siteSetting } from "@/lib/db/schema";
import { decryptSetting, encryptSetting } from "@/lib/site-settings/crypto";

export type SiteTheme = "dark" | "light";
export const NVIDIA_API_KEY_SETTING = "nvidia_api_key";
export const SITE_THEME_SETTING = "global_theme";

export async function getEncryptedSetting(database: AppDatabase, key: string, encryptionSecret: string) {
  const [row] = await database
    .select({ value: siteSetting.value })
    .from(siteSetting)
    .where(eq(siteSetting.key, key))
    .limit(1);

  return row ? decryptSetting(row.value, encryptionSecret) : null;
}

export async function setEncryptedSetting(
  database: AppDatabase,
  key: string,
  value: string,
  encryptionSecret: string,
) {
  const encryptedValue = encryptSetting(value, encryptionSecret);
  await database
    .insert(siteSetting)
    .values({ key, value: encryptedValue, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: siteSetting.key,
      set: { value: encryptedValue, updatedAt: new Date() },
    });
}

export async function deleteSiteSetting(database: AppDatabase, key: string) {
  await database.delete(siteSetting).where(eq(siteSetting.key, key));
}

export async function getStoredNvidiaApiKey(database: AppDatabase, encryptionSecret: string) {
  return getEncryptedSetting(database, NVIDIA_API_KEY_SETTING, encryptionSecret);
}

export async function getGlobalSiteTheme(database: AppDatabase, encryptionSecret: string): Promise<SiteTheme | null> {
  const value = await getEncryptedSetting(database, SITE_THEME_SETTING, encryptionSecret);
  return value === "dark" || value === "light" ? value : null;
}

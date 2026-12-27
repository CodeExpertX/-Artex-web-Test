import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const doubles = vi.hoisted(() => ({
  isLocalAuthPreviewEnabled: vi.fn(),
  getCurrentSession: vi.fn(),
  getDatabase: vi.fn(),
  getServerConfig: vi.fn(),
  getStoredNvidiaApiKey: vi.fn(),
  getGlobalSiteTheme: vi.fn(),
  setEncryptedSetting: vi.fn(),
  deleteSiteSetting: vi.fn(),
  isTrustedMutationOrigin: vi.fn(),
}));

vi.mock("@/lib/auth/preview", () => ({ isLocalAuthPreviewEnabled: doubles.isLocalAuthPreviewEnabled }));
vi.mock("@/lib/auth/session", () => ({ getCurrentSession: doubles.getCurrentSession }));
vi.mock("@/lib/db", () => ({ getDatabase: doubles.getDatabase }));
vi.mock("@/lib/env", () => ({ getServerConfig: doubles.getServerConfig }));
vi.mock("@/lib/security/origin", () => ({ isTrustedMutationOrigin: doubles.isTrustedMutationOrigin }));
vi.mock("@/lib/site-settings/store", () => ({
  deleteSiteSetting: doubles.deleteSiteSetting,
  getGlobalSiteTheme: doubles.getGlobalSiteTheme,
  getStoredNvidiaApiKey: doubles.getStoredNvidiaApiKey,
  NVIDIA_API_KEY_SETTING: "nvidia_api_key",
  setEncryptedSetting: doubles.setEncryptedSetting,
  SITE_THEME_SETTING: "global_theme",
}));

import { GET, PATCH } from "@/app/api/owner/settings/route";

const database = { testDatabase: true };
const config = { authSecret: "a-test-auth-secret-long-enough-for-settings", trustedOrigins: [], authBaseUrl: "https://artex.example.test" };

function settingsPatch(body: unknown) {
  return new Request("https://artex.example.test/api/owner/settings", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      origin: "https://artex.example.test",
    },
    body: JSON.stringify(body),
  });
}

describe("owner settings route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doubles.isLocalAuthPreviewEnabled.mockReturnValue(false);
    doubles.getCurrentSession.mockResolvedValue({ isOwner: true });
    doubles.getDatabase.mockReturnValue(database);
    doubles.getServerConfig.mockReturnValue(config);
    doubles.getStoredNvidiaApiKey.mockResolvedValue("server-only-key");
    doubles.getGlobalSiteTheme.mockResolvedValue("dark");
    doubles.setEncryptedSetting.mockResolvedValue(undefined);
    doubles.deleteSiteSetting.mockResolvedValue(undefined);
    doubles.isTrustedMutationOrigin.mockReturnValue(true);
    vi.stubEnv("NVIDIA_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns owner settings metadata without returning the saved API key", async () => {
    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ apiKeyConfigured: true, apiKeySource: "dashboard", globalTheme: "dark" });
    expect(JSON.stringify(payload)).not.toContain("server-only-key");
  });

  it("requires owner access and rejects cross-origin writes", async () => {
    doubles.getCurrentSession.mockResolvedValue({ isOwner: false });
    expect((await PATCH(settingsPatch({ globalTheme: "light" }))).status).toBe(403);
    expect(doubles.setEncryptedSetting).not.toHaveBeenCalled();

    doubles.getCurrentSession.mockResolvedValue({ isOwner: true });
    doubles.isTrustedMutationOrigin.mockReturnValue(false);
    expect((await PATCH(settingsPatch({ globalTheme: "light" }))).status).toBe(403);
    expect(doubles.setEncryptedSetting).not.toHaveBeenCalled();
  });

  it("keeps local preview read-only and disconnected from persisted settings", async () => {
    doubles.isLocalAuthPreviewEnabled.mockReturnValue(true);

    const previewGet = await GET();
    expect(await previewGet.json()).toEqual({
      apiKeyConfigured: false,
      apiKeySource: "none",
      globalTheme: null,
    });
    const previewPatch = await PATCH(settingsPatch({ globalTheme: "light" }));

    expect(previewPatch.status).toBe(403);
    expect(doubles.getDatabase).not.toHaveBeenCalled();
    expect(doubles.setEncryptedSetting).not.toHaveBeenCalled();
  });
});

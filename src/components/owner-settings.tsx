"use client";

import { KeyRound, Palette, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

type OwnerSettingsState = {
  apiKeyConfigured: boolean;
  apiKeySource: "dashboard" | "environment" | "none";
  globalTheme: "dark" | "light" | null;
};

const EMPTY_SETTINGS: OwnerSettingsState = {
  apiKeyConfigured: false,
  apiKeySource: "none",
  globalTheme: null,
};

export function OwnerSettings() {
  const [settings, setSettings] = useState<OwnerSettingsState>(EMPTY_SETTINGS);
  const [apiKey, setApiKey] = useState("");
  const [themeSelection, setThemeSelection] = useState("default");
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/owner/settings", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as OwnerSettingsState & { message?: string };
        if (!response.ok) throw new Error(payload.message || "Owner settings are unavailable.");
        if (!active) return;
        setSettings(payload);
        setThemeSelection(payload.globalTheme ?? "default");
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Owner settings are unavailable.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => { active = false; };
  }, []);

  async function saveSettings(patch: { apiKey?: string | null; globalTheme?: "dark" | "light" | null }) {
    setError("");
    setNotice("");
    const response = await fetch("/api/owner/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    const payload = await response.json() as OwnerSettingsState & { message?: string };
    if (!response.ok) throw new Error(payload.message || "The setting could not be saved.");
    setSettings(payload);
  }

  async function saveApiKey() {
    if (!apiKey.trim() || isSavingKey) return;
    setIsSavingKey(true);
    try {
      await saveSettings({ apiKey: apiKey.trim() });
      setApiKey("");
      setNotice("NVIDIA API key saved securely on the server.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The API key could not be saved.");
    } finally {
      setIsSavingKey(false);
    }
  }

  async function removeApiKey() {
    if (isSavingKey) return;
    setIsSavingKey(true);
    try {
      await saveSettings({ apiKey: null });
      setNotice(settings.apiKeySource === "environment"
        ? "The dashboard override was removed. The server environment key remains active."
        : "Saved NVIDIA API key removed.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The API key could not be removed.");
    } finally {
      setIsSavingKey(false);
    }
  }

  async function saveTheme() {
    if (isSavingTheme) return;
    setIsSavingTheme(true);
    try {
      await saveSettings({ globalTheme: themeSelection === "default" ? null : themeSelection as "dark" | "light" });
      setNotice("Site-wide appearance saved.");
      window.location.reload();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The site appearance could not be saved.");
    } finally {
      setIsSavingTheme(false);
    }
  }

  return (
    <div className="owner-settings-content">
      <section className="owner-setting-card" aria-labelledby="owner-provider-heading">
        <div className="owner-setting-heading">
          <span className="owner-setting-icon"><KeyRound size={17} strokeWidth={1.8} /></span>
          <div>
            <span className="section-overline">AI PROVIDER</span>
            <h2 id="owner-provider-heading">NVIDIA API key</h2>
            <p>Configure the shared server-side key used for chat requests.</p>
          </div>
        </div>

        {isLoading ? <p className="owner-setting-status">Loading saved settings…</p> : (
          <>
            <p className="owner-setting-status">
              {settings.apiKeyConfigured
                ? settings.apiKeySource === "dashboard" ? "A dashboard key is saved and encrypted." : "A server environment key is active."
                : "No NVIDIA key is configured yet."}
            </p>
            <label className="owner-setting-field">
              {settings.apiKeyConfigured ? "Replace API key" : "API key"}
              <input
                type="password"
                autoComplete="new-password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                maxLength={512}
                placeholder="Paste a new NVIDIA API key"
                disabled={isSavingKey}
              />
            </label>
            <div className="owner-setting-actions">
              <button className="owner-primary-button" type="button" onClick={() => void saveApiKey()} disabled={!apiKey.trim() || isSavingKey}>
                {isSavingKey ? "Saving…" : "Save key"}
              </button>
              {settings.apiKeyConfigured ? (
                <button className="owner-secondary-button" type="button" onClick={() => void removeApiKey()} disabled={isSavingKey}>
                  Remove dashboard key
                </button>
              ) : null}
            </div>
            <p className="owner-setting-footnote">The key is encrypted in PostgreSQL, never returned to the browser, and never placed in JavaScript. NVIDIA usage still follows your provider account’s quota and billing.</p>
          </>
        )}
      </section>

      <section className="owner-setting-card" aria-labelledby="owner-theme-heading">
        <div className="owner-setting-heading">
          <span className="owner-setting-icon"><Palette size={17} strokeWidth={1.8} /></span>
          <div>
            <span className="section-overline">SITE APPEARANCE</span>
            <h2 id="owner-theme-heading">Default website theme</h2>
            <p>Choose the theme new and existing visitors see across Artex.</p>
          </div>
        </div>

        <label className="owner-setting-field">
          Global theme
          <select value={themeSelection} onChange={(event) => setThemeSelection(event.target.value)} disabled={isLoading || isSavingTheme}>
            <option value="default">Use each visitor’s preference</option>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <button className="owner-primary-button" type="button" onClick={() => void saveTheme()} disabled={isLoading || isSavingTheme}>
          {isSavingTheme ? "Saving…" : "Save appearance"}
        </button>
        <p className="owner-setting-footnote">A global theme overrides individual appearance choices while it is set. More design controls can be added here later.</p>
      </section>

      {error ? <p className="owner-setting-alert" role="alert">{error}</p> : null}
      {notice ? <p className="owner-setting-notice" role="status"><ShieldCheck size={14} />{notice}</p> : null}
    </div>
  );
}

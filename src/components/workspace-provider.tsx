"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { ThemePreference } from "@/lib/navigation";

type WorkspaceContextValue = {
  themePreference: ThemePreference;
  globalTheme: "dark" | "light" | null;
  setThemePreference: (theme: ThemePreference) => void;
};

const STORAGE_KEY = "artex:theme";
const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const themeListeners = new Set<() => void>();
let inMemoryTheme: ThemePreference = "dark";

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "dark" || value === "light" || value === "system";
}

function getThemeSnapshot(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isThemePreference(stored)) {
      inMemoryTheme = stored;
      return stored;
    }
  } catch {
    // Fall back to the in-memory preference when storage is unavailable.
  }
  return inMemoryTheme;
}

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    inMemoryTheme = isThemePreference(event.newValue) ? event.newValue : "dark";
    themeListeners.forEach((notify) => notify());
  };
  window.addEventListener("storage", handleStorage);

  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function resolveTheme(preference: ThemePreference): "dark" | "light" {
  if (preference !== "system") return preference;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyTheme(preference: ThemePreference) {
  document.documentElement.dataset.theme = resolveTheme(preference);
  document.documentElement.dataset.themePreference = preference;
}

export function WorkspaceProvider({
  children,
  globalTheme = null,
}: {
  children: ReactNode;
  globalTheme?: "dark" | "light" | null;
}) {
  const themePreference = useSyncExternalStore<ThemePreference>(
    subscribeToTheme,
    () => globalTheme ?? getThemeSnapshot(),
    () => globalTheme ?? "dark",
  );

  useEffect(() => {
    applyTheme(themePreference);
    const mediaQuery = window.matchMedia("(prefers-color-scheme: light)");
    const handleSystemChange = () => {
      if (themePreference === "system") applyTheme("system");
    };
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [themePreference]);

  const setThemePreference = useCallback((theme: ThemePreference) => {
    if (globalTheme) return;
    inMemoryTheme = theme;
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Theme still applies for this session if browser storage is blocked.
    }
    applyTheme(theme);
    themeListeners.forEach((listener) => listener());
  }, [globalTheme]);

  const value = useMemo(
    () => ({ themePreference, globalTheme, setThemePreference }),
    [themePreference, globalTheme, setThemePreference],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceTheme() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspaceTheme must be used inside WorkspaceProvider");
  return context;
}

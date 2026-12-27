"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "@/lib/navigation";
import { useWorkspaceTheme } from "@/components/workspace-provider";

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}[] = [
  { value: "dark", label: "Dark", description: "Soft charcoal surfaces and warm highlights.", icon: Moon },
  { value: "light", label: "Light", description: "A bright, low-contrast workspace.", icon: Sun },
  { value: "system", label: "System", description: "Follow your device appearance setting.", icon: Monitor },
];

export function ThemeSettings() {
  const { themePreference, globalTheme, setThemePreference } = useWorkspaceTheme();

  return (
    <div className="theme-settings">
      <div className="theme-settings-heading">
        <div>
          <span className="section-overline">APPEARANCE</span>
          <h2>{globalTheme ? "Site-wide appearance" : "Choose your theme"}</h2>
          <p>{globalTheme ? "The owner has set this theme for all visitors." : "Your choice is saved in this browser only."}</p>
        </div>
      </div>
      <div className="theme-option-list" role="group" aria-label="Appearance preference">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = themePreference === option.value;
          return (
            <button
              className={`theme-option${selected ? " is-selected" : ""}`}
              type="button"
              key={option.value}
              aria-pressed={selected}
              disabled={Boolean(globalTheme)}
              onClick={() => setThemePreference(option.value)}
            >
              <span className="theme-option-icon"><Icon size={17} strokeWidth={1.8} /></span>
              <span className="theme-option-copy">
                <span>{option.label}</span>
                <span>{option.description}</span>
              </span>
              <span className="theme-option-check">{selected ? <Check size={15} /> : null}</span>
            </button>
          );
        })}
      </div>
      <div className="theme-settings-footnote">
        <span className="theme-settings-dot" />
        <span>{globalTheme ? "The site-wide theme is controlled by the owner dashboard." : "Appearance is local to this browser and is not synced to an account."}</span>
      </div>
    </div>
  );
}

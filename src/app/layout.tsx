import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { WorkspaceProvider } from "@/components/workspace-provider";
import { getDatabase } from "@/lib/db";
import { getServerConfig, getServerConfigStatus } from "@/lib/env";
import { getGlobalSiteTheme } from "@/lib/site-settings/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Artex — AI workspace",
    template: "%s · Artex",
  },
  description: "A thoughtful workspace for conversations, projects, tools, and code.",
};

async function loadGlobalTheme(): Promise<"dark" | "light" | null> {
  if (!getServerConfigStatus().ready) return null;

  try {
    const config = getServerConfig();
    return await getGlobalSiteTheme(getDatabase(), config.authSecret);
  } catch {
    return null;
  }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const globalTheme = await loadGlobalTheme();

  return (
    <html lang="en" data-theme={globalTheme ?? undefined} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <WorkspaceProvider globalTheme={globalTheme}>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { WorkspaceProvider } from "@/components/workspace-provider";

export const metadata: Metadata = {
  title: {
    default: "Artex — AI workspace",
    template: "%s · Artex",
  },
  description: "A thoughtful workspace for conversations, projects, tools, and code.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}

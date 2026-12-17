import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getCurrentSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AuthenticatedWorkspaceLayout({ children }: { children: ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect("/sign-in");

  return (
    <WorkspaceShell user={{ name: session.user.name, email: session.user.email }}>
      {children}
    </WorkspaceShell>
  );
}

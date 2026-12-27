import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";
import { isOwnerAccessCodeConfigured } from "@/lib/auth/owner-access";
import { getCurrentSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AuthenticatedWorkspaceLayout({ children }: { children: ReactNode }) {
  const previewMode = isLocalAuthPreviewEnabled();
  const session = previewMode ? null : await getCurrentSession();
  if (!session && !previewMode) redirect(isOwnerAccessCodeConfigured() ? "/owner-access" : "/sign-in");

  const user = session
    ? { name: session.user.name, email: session.user.email }
    : { name: "Preview guest", email: "preview@local.invalid" };

  return (
    <WorkspaceShell user={user} previewMode={previewMode} ownerMode={Boolean(session?.isOwner)}>
      {children}
    </WorkspaceShell>
  );
}

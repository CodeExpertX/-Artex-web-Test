import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth-screen";
import { getCurrentSession } from "@/lib/auth/session";
import { safeReturnPath } from "@/lib/auth/redirect";
import { getServerConfigStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const returnTo = safeReturnPath(Array.isArray(params.next) ? params.next[0] : params.next);
  const configStatus = getServerConfigStatus();

  if (configStatus.ready && await getCurrentSession()) {
    redirect(returnTo);
  }

  return <AuthScreen configStatus={configStatus} returnTo={returnTo} />;
}

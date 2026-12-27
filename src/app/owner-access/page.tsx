import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OwnerAccessForm } from "@/components/owner-access-form";
import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";
import { isOwnerAccessCodeConfigured, OWNER_ACCESS_COOKIE_NAME, verifyOwnerAccessToken } from "@/lib/auth/owner-access";

export const dynamic = "force-dynamic";

export default async function OwnerAccessPage() {
  if (isLocalAuthPreviewEnabled()) redirect("/");
  const token = (await cookies()).get(OWNER_ACCESS_COOKIE_NAME)?.value;
  if (verifyOwnerAccessToken(token)) redirect("/");

  return <OwnerAccessForm configured={isOwnerAccessCodeConfigured()} />;
}

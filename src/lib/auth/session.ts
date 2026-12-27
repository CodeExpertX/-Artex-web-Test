import { cookies, headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import {
  OWNER_ACCESS_COOKIE_NAME,
  OWNER_ACCESS_USER,
  ownerAccessEmail,
  verifyOwnerAccessToken,
} from "@/lib/auth/owner-access";
import { getServerConfigStatus } from "@/lib/env";

export type CurrentSession = {
  user: { id: string; name: string; email: string };
  isOwner: boolean;
};

export async function getCurrentSession(): Promise<CurrentSession | null> {
  const ownerToken = (await cookies()).get(OWNER_ACCESS_COOKIE_NAME)?.value;
  if (verifyOwnerAccessToken(ownerToken)) {
    return {
      user: { ...OWNER_ACCESS_USER, email: ownerAccessEmail() },
      isOwner: true,
    };
  }

  if (!getServerConfigStatus().ready) return null;

  try {
    const session = await getAuth().api.getSession({ headers: await headers() });
    return session
      ? {
          user: {
            id: session.user.id,
            name: session.user.name,
            email: session.user.email,
          },
          isOwner: false,
        }
      : null;
  } catch {
    console.error("Artex could not validate the current session against PostgreSQL.");
    throw new Error("The authentication service is temporarily unavailable.");
  }
}

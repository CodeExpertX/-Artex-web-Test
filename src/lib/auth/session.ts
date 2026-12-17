import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getServerConfigStatus } from "@/lib/env";

export async function getCurrentSession() {
  if (!getServerConfigStatus().ready) return null;

  try {
    return await getAuth().api.getSession({ headers: await headers() });
  } catch {
    console.error("Artex could not validate the current session against PostgreSQL.");
    throw new Error("The authentication service is temporarily unavailable.");
  }
}

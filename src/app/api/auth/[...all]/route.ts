import { getAuth } from "@/lib/auth";
import { getServerConfigStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

async function handleAuthRequest(request: Request) {
  if (!getServerConfigStatus().ready) {
    return Response.json(
      { message: "Authentication is not configured on this server." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return getAuth().handler(request);
}

export { handleAuthRequest as GET, handleAuthRequest as POST };

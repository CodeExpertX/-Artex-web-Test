import { WorkspaceHome } from "@/components/workspace-home";
import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";
import { getDatabase } from "@/lib/db";
import { getServerConfig, getServerConfigStatus } from "@/lib/env";
import { getNvidiaProviderStatus } from "@/lib/providers/nvidia";
import { getStoredNvidiaApiKey } from "@/lib/site-settings/store";

export default async function HomePage() {
  const previewMode = isLocalAuthPreviewEnabled();
  let providerEnv = process.env;

  if (!previewMode && getServerConfigStatus().ready) {
    try {
      const config = getServerConfig();
      const storedKey = await getStoredNvidiaApiKey(getDatabase(), config.authSecret);
      if (storedKey) providerEnv = { ...process.env, NVIDIA_API_KEY: storedKey };
    } catch {
      // Use the environment key, if configured, while storage is unavailable.
    }
  }

  return <WorkspaceHome providerStatus={getNvidiaProviderStatus(providerEnv)} previewMode={previewMode} />;
}

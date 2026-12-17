import { WorkspaceHome } from "@/components/workspace-home";
import { getNvidiaProviderStatus } from "@/lib/providers/nvidia";

export default function HomePage() {
  const providerStatus = getNvidiaProviderStatus();
  return <WorkspaceHome providerStatus={providerStatus} />;
}

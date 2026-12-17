import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Compass,
  Cpu,
  FolderKanban,
  LibraryBig,
  ListChecks,
  Plug,
  Puzzle,
  Settings2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { SectionContent } from "@/lib/navigation";
import type { NvidiaProviderStatus } from "@/lib/providers/nvidia";
import { ThemeSettings } from "@/components/theme-settings";

const SECTION_ICONS: Record<SectionContent["icon"], LucideIcon> = {
  home: Activity,
  projects: FolderKanban,
  library: LibraryBig,
  explore: Compass,
  plugins: Puzzle,
  tools: Plug,
  providers: Cpu,
  tasks: ListChecks,
  settings: Settings2,
};

export function SectionPage({
  content,
  providerStatus,
}: {
  content: SectionContent;
  providerStatus?: NvidiaProviderStatus;
}) {
  const Icon = SECTION_ICONS[content.icon];
  const isSettings = content.slug === "settings";
  const currentStatus = providerStatus
    ? providerStatus.ready ? "Ready" : providerStatus.reason === "unsupported-model" ? "Model not allowed" : "Not configured"
    : content.status;

  return (
    <div className="section-page">
      <header className="section-page-header">
        <div className="section-page-eyebrow"><span />{content.eyebrow}</div>
        <div className="section-title-row">
          <div>
            <h1>{content.title}</h1>
            <p>{content.description}</p>
          </div>
          <span className={`availability-pill${currentStatus === "Available" || currentStatus === "Ready" ? " is-available" : ""}`}>
            <span />{currentStatus}
          </span>
        </div>
      </header>

      <div className="section-page-layout">
        <section className="section-primary-panel">
          {isSettings ? (
            <ThemeSettings />
          ) : content.slug === "providers" ? (
            <div className="section-empty-state">
              <div className="section-empty-icon"><Icon size={22} strokeWidth={1.6} /></div>
              <span className="section-empty-kicker">Operator-managed NVIDIA NIM</span>
              <h2>{providerStatus?.ready ? "NVIDIA is ready for requests." : "NVIDIA API is not configured."}</h2>
              <p>
                {providerStatus?.ready
                  ? `Artex sends prompts to ${providerStatus.modelLabel} through the server-side NVIDIA adapter.`
                  : providerStatus?.reason === "unsupported-model"
                    ? "The configured model is not in Artex’s server-side allowlist. Choose a supported model in server configuration."
                    : "Set NVIDIA_API_KEY in the server environment and restart the app. The key is never sent to browser code."}
              </p>
              {providerStatus?.modelLabel && providerStatus.reason !== "unsupported-model"
                ? <p className="provider-model-note">Configured model: {providerStatus.modelLabel}</p>
                : null}
              <Link className="text-link" href="/">
                <ArrowLeft size={14} aria-hidden="true" /> Back to the workspace
              </Link>
            </div>
          ) : (
            <div className="section-empty-state">
              <div className="section-empty-icon"><Icon size={22} strokeWidth={1.6} /></div>
              <span className="section-empty-kicker">A clear starting point</span>
              <h2>This area is not connected yet.</h2>
              <p>{content.detail}</p>
              <Link className="text-link" href="/">
                <ArrowLeft size={14} aria-hidden="true" /> Back to the workspace
              </Link>
            </div>
          )}
        </section>

        <aside className="section-aside-panel">
          <div className="aside-panel-icon"><Activity size={17} strokeWidth={1.8} /></div>
          <div className="aside-panel-label">BUILD STATUS</div>
          <h2>Designed to grow in layers.</h2>
          <p>
            {providerStatus?.ready
              ? "NVIDIA inference is enabled through the server adapter. Other integrations remain intentionally unavailable."
              : content.slug === "providers"
                ? "NVIDIA access is disabled until the operator supplies a valid server-side key and supported model."
                : "Artex is being developed in deliberate phases. Placeholder areas do not imply that future services are already running."}
          </p>
          <div className="aside-panel-rule" />
          <div className="aside-panel-foot">
            <span className="aside-status-dot" /> Honest status, no sample data
          </div>
        </aside>
      </div>

      <div className="section-page-footnote">
        <span>ARTEX WORKSPACE</span>
        <span>{providerStatus?.ready ? "NVIDIA provider configured server-side" : content.slug === "providers" ? "No provider key exposed to the browser" : "Early foundation · No connected services"}</span>
      </div>
    </div>
  );
}

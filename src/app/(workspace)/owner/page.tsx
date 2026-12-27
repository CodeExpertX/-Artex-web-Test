import { ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { OwnerSettings } from "@/components/owner-settings";
import { isLocalAuthPreviewEnabled } from "@/lib/auth/preview";
import { getCurrentSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function OwnerDashboardPage() {
  const session = await getCurrentSession();
  if (!session?.isOwner && !isLocalAuthPreviewEnabled()) redirect("/");

  return (
    <div className="section-page owner-dashboard-page">
      <header className="section-page-header">
        <div className="section-page-eyebrow"><span />OWNER CONTROL ROOM</div>
        <div className="section-title-row">
          <div>
            <h1>Owner dashboard</h1>
            <p>Manage server-side provider access and the site-wide appearance.</p>
          </div>
          <span className="availability-pill is-available"><span />Owner only</span>
        </div>
      </header>

      <div className="section-page-layout">
        <section className="section-primary-panel owner-primary-panel">
          <OwnerSettings />
        </section>
        <aside className="section-aside-panel">
          <div className="aside-panel-icon"><ShieldCheck size={17} strokeWidth={1.8} /></div>
          <div className="aside-panel-label">PRIVATE CONTROLS</div>
          <h2>Secrets stay server-side.</h2>
          <p>The NVIDIA key is encrypted in the database. The owner code and saved key are never embedded in browser JavaScript or returned to the page.</p>
          <div className="aside-panel-rule" />
          <div className="aside-panel-foot"><span className="aside-status-dot" />Owner access required</div>
        </aside>
      </div>
    </div>
  );
}

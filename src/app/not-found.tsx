import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <div className="not-found-page">
      <span className="not-found-icon"><Sparkles size={20} /></span>
      <p className="section-overline">NOT FOUND</p>
      <h1>That page is not part of this workspace.</h1>
      <p>Try a workspace destination from the sidebar, or return to the home screen.</p>
      <Link href="/" className="text-link"><ArrowLeft size={14} /> Back to Artex</Link>
    </div>
  );
}

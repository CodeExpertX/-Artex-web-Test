"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

export function OwnerAccessForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configured || isSubmitting) return;

    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/owner/access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!response.ok) {
        setError(response.status === 401
          ? "That owner code didn’t match. Try again."
          : response.status === 429
            ? "Too many attempts. Wait a minute and try again."
            : "Owner access isn’t ready. Check the server setup and try again.");
        return;
      }

      setCode("");
      router.replace("/");
      router.refresh();
    } catch {
      setError("Owner access is temporarily unavailable. Try again shortly.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="owner-access-title">
        <Link className="auth-brand" href="/" aria-label="Artex home">
          <span className="auth-brand-mark" aria-hidden="true">A</span>
          <span>artex</span>
        </Link>
        <div className="auth-card-heading">
          <span className="auth-eyebrow">OWNER ACCESS</span>
          <h1 id="owner-access-title">Welcome, owner.</h1>
          <p>Enter your private owner code to open the workspace and dashboard.</p>
        </div>

        {!configured ? (
          <div className="auth-setup-notice" role="status">
            <div>
              <strong>Owner access isn’t configured.</strong>
              <p>Set a strong, server-only <code>ARTEX_OWNER_ACCESS_CODE</code> in your deployment environment. Use at least 32 random characters.</p>
            </div>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field">
              Owner code
              <input
                type="password"
                name="owner-code"
                autoComplete="current-password"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                maxLength={512}
                required
                disabled={isSubmitting}
              />
            </label>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <button className="auth-submit" type="submit" disabled={isSubmitting || !code}>
              {isSubmitting ? "Checking…" : "Open workspace"}
            </button>
          </form>
        )}

        <p className="auth-card-foot">
          The code is checked on the server and is never included in the app’s JavaScript bundle.
        </p>
        <p className="auth-mode-switch">
          <span>Prefer account sign-in?</span> <Link href="/sign-in">Use sign in</Link>
        </p>
      </section>
    </main>
  );
}

"use client";

import { AlertTriangle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import type { ServerConfigStatus } from "@/lib/env";

type AuthScreenProps = {
  configStatus: ServerConfigStatus;
  returnTo: string;
};

export function AuthScreen({ configStatus, returnTo }: AuthScreenProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!configStatus.ready || isSubmitting) return;

    setError("");
    setSuccess("");
    setIsSubmitting(true);

    try {
      const result = mode === "sign-up"
        ? await authClient.signUp.email({ name, email, password, callbackURL: returnTo })
        : await authClient.signIn.email({ email, password, callbackURL: returnTo });

      if (result.error) {
        setError(
          result.error.code === "EMAIL_NOT_VERIFIED"
            ? "Verify your email using the link we sent, then sign in again."
            : result.error.code === "INVALID_EMAIL_OR_PASSWORD" || result.error.code === "INVALID_CREDENTIALS"
              ? "The email or password is incorrect."
              : "We couldn't complete that request. Check your details and try again.",
        );
        return;
      }

      if (mode === "sign-up" && configStatus.emailVerificationEnabled) {
        setSuccess("Check your inbox for a verification link before signing in.");
        return;
      }

      router.replace(returnTo);
      router.refresh();
    } catch {
      setError("The authentication service is temporarily unavailable. Try again shortly.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function switchMode(nextMode: "sign-in" | "sign-up") {
    setMode(nextMode);
    setError("");
    setSuccess("");
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <Link className="auth-brand" href="/" aria-label="Artex home">
          <span className="auth-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 28 28" fill="none">
              <path d="M14 3.5 24 21H4L14 3.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="m14 11.2 5.5 9.6h-11L14 11.2Z" fill="currentColor" fillOpacity=".82" />
            </svg>
          </span>
          <span>artex</span>
        </Link>

        <div className="auth-card-heading">
          <span className="auth-eyebrow"><ShieldCheck size={13} /> PRIVATE WORKSPACE</span>
          <h1 id="auth-title">{mode === "sign-in" ? "Welcome back." : "Create your account."}</h1>
          <p>{mode === "sign-in" ? "Sign in to continue to your Artex workspace." : "Start with a secure Artex account."}</p>
        </div>

        {!configStatus.ready ? (
          <div className="auth-setup-notice" role="status">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>Authentication is not configured on this server.</strong>
              <p>Set the required server environment variables, then restart the app.</p>
              <ul>
                {configStatus.missing.map((key) => <li key={`missing-${key}`}>Missing: <code>{key}</code></li>)}
                {configStatus.invalid.map((key) => <li key={`invalid-${key}`}>Invalid: <code>{key}</code></li>)}
              </ul>
            </div>
          </div>
        ) : null}

        {configStatus.ready && !configStatus.emailVerificationEnabled ? (
          <div className="auth-limitation" role="note">
            Email verification is disabled. New accounts can sign in immediately; add SMTP settings if you want email verification.
          </div>
        ) : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "sign-up" ? (
            <label className="auth-field">
              Name
              <input
                type="text"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={1}
                maxLength={100}
                required
                disabled={!configStatus.ready || isSubmitting}
              />
            </label>
          ) : null}
          <label className="auth-field">
            Email
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={320}
              required
              disabled={!configStatus.ready || isSubmitting}
            />
          </label>
          <label className="auth-field">
            Password
            <input
              type="password"
              name="password"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={12}
              maxLength={128}
              required
              disabled={!configStatus.ready || isSubmitting}
            />
            {mode === "sign-up" ? <small>Use 12–128 characters.</small> : null}
          </label>

          {error ? <p className="auth-error" role="alert">{error}</p> : null}
          {success ? <p className="auth-success" role="status">{success}</p> : null}

          <button className="auth-submit" type="submit" disabled={!configStatus.ready || isSubmitting}>
            {isSubmitting ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="auth-mode-switch">
          <span>{mode === "sign-in" ? "New to Artex?" : "Already have an account?"}</span>
          <button
            type="button"
            onClick={() => switchMode(mode === "sign-in" ? "sign-up" : "sign-in")}
          >
            {mode === "sign-in" ? "Create an account" : "Sign in"}
          </button>
        </div>

        <p className="auth-card-foot">
          Your credentials are handled by Artex authentication and are never sent to an AI provider.
        </p>
      </section>
    </main>
  );
}

# Authentication and PostgreSQL setup

Phase 2 provides email/password authentication and server-side sessions. Production requires a database URL, an auth secret, and the canonical HTTPS auth URL. SMTP verification and trusted proxy IPs are optional for basic login; the sign-in screen reports missing or invalid required settings without exposing their values.

## Local setup

1. Create a PostgreSQL database you control.
2. Copy `.env.example` to `.env.local`.
3. Set `DATABASE_URL` and a fresh `BETTER_AUTH_SECRET` (at least 32 characters). Generate a secret with `openssl rand -base64 32`; never commit or share it.
4. Apply the migration and run the app:

```bash
npm run db:migrate
npm run dev
```

`npm run db:generate` reads the schema and writes a migration without connecting to PostgreSQL. `npm run db:migrate` connects to `DATABASE_URL` and applies checked-in migrations. Drizzle CLI loads `.env` and `.env.local` through Next's environment loader.

Email verification is optional. If both `SMTP_URL` and `EMAIL_FROM` are configured, new accounts must verify their email before signing in. If both are omitted, a new account can sign in immediately, but ownership of the email address is not verified. This basic mode is convenient for initial setup; enable SMTP verification before opening sign-up broadly to the public.

## Environment variables

| Variable | Local development | Production | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | PostgreSQL URL with a database name. Production accepts only certificate-verifying TLS settings (`sslmode=verify-full`, if specified). |
| `BETTER_AUTH_SECRET` | Required | Required | At least 32 characters; use a unique high-entropy value and rotate deliberately. |
| `BETTER_AUTH_URL` | Optional | Required | Canonical auth origin. Production must be HTTPS and contain no path, query, credentials, or fragment. |
| `ARTEX_OWNER_ACCESS_CODE` | Optional | Optional | Separate owner-only sign-in code; at least 32 random characters. Store only as a server-side secret. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional | Optional | Comma-separated exact origins; wildcards are rejected. |
| `BETTER_AUTH_TRUSTED_PROXIES` | Optional | Optional (recommended) | Exact proxy IPs/CIDRs that append to `x-forwarded-for`. Obtain these from the host; broad networks are rejected. Configure them to harden rate-limit IP attribution. Do not guess or use `0.0.0.0/0`. |
| `SMTP_URL` | Optional | Optional | Set together with `EMAIL_FROM` to enable email verification. `smtp://` requires STARTTLS; `smtps://` uses direct TLS. Credentials, if used, must be URL-encoded. |
| `EMAIL_FROM` | Optional | Optional | Required together with `SMTP_URL` to enable verification. Sender address/display name, e.g. `Artex <noreply@example.com>`. Line breaks are rejected. |

Never expose these values through `NEXT_PUBLIC_` variables or include them in logs, screenshots, build output, or Git.

## Owner access and dashboard

Set `ARTEX_OWNER_ACCESS_CODE` to enable the separate owner sign-in page at `/owner-access`. Use a high-entropy value of at least 32 random characters, store it only in deployment secret storage, and restrict access to it. Owner sign-in is rate-limited in PostgreSQL and issues a seven-day, signed, `HttpOnly` cookie; rotating the code invalidates existing owner cookies. The code is never shipped in the client bundle.

The owner dashboard at `/owner` can save a shared NVIDIA API key and a global dark/light theme. The NVIDIA key is encrypted with AES-256-GCM in the `site_setting` table using a key derived from `BETTER_AUTH_SECRET`; it is not returned to the browser. Chat requests still consume the configured NVIDIA account's quota and billing. Run `npm run db:migrate` before enabling these settings so the `site_setting` table exists. Until the owner code is configured, normal email/password sign-in remains available.

## Security behavior

- Passwords must be 12–128 characters and are hashed by Better Auth.
- When SMTP verification is enabled, email links expire after one hour and a session is issued only after verification. Without SMTP settings, sign-up creates an unverified account and signs it in immediately.
- Sessions are stored in PostgreSQL, last seven days, refresh periodically, and are checked against the database; cookie session caching is disabled so sign-out revocation is effective.
- Sign-in and sign-up rate limits are stored in PostgreSQL (5/minute and 3/minute respectively). Configure the real trusted proxy chain in production to harden client-IP attribution; without it, do not rely on IP-based limits as a strong abuse-control boundary.
- Origin checks remain enabled. Auth cookies use the `artex` prefix and secure cookies in production.
- Workspace pages validate the session on the server. No client-supplied user ID is treated as authorization.
- The connection pool is bounded; production PostgreSQL TLS verifies certificates. Migrations are applied explicitly, never on application startup.

## Current limitations

Password recovery, account administration, multi-user workspaces, and authorization for other product resources are not implemented. NVIDIA credentials and conversation ownership are documented separately in [ADR-003](adr/0003-provider-conversation-security.md). The current schema and session tests are not a substitute for a production security review. Integration tests use PGlite; this environment did not apply the migration to a real PostgreSQL service or send mail through a live SMTP provider.

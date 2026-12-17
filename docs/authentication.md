# Authentication and PostgreSQL setup

Phase 2 provides email/password authentication and server-side sessions. Auth is unavailable until the required server configuration is valid; the sign-in screen reports missing or invalid setting names without exposing their values.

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

In local development, SMTP is optional. If both `SMTP_URL` and `EMAIL_FROM` are configured, email verification is enabled. Without them, local development can create unverified accounts and is **not suitable for public deployment**.

## Environment variables

| Variable | Local development | Production | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required | PostgreSQL URL with a database name. Production accepts only certificate-verifying TLS settings (`sslmode=verify-full`, if specified). |
| `BETTER_AUTH_SECRET` | Required | Required | At least 32 characters; use a unique high-entropy value and rotate deliberately. |
| `BETTER_AUTH_URL` | Optional | Required | Canonical auth origin. Production must be HTTPS and contain no path, query, credentials, or fragment. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional | Optional | Comma-separated exact origins; wildcards are rejected. |
| `BETTER_AUTH_TRUSTED_PROXIES` | Optional | Required | Exact proxy IPs/CIDRs that append to `x-forwarded-for`. Obtain these from the host; broad networks are rejected. Do not guess or use `0.0.0.0/0`. |
| `SMTP_URL` | Optional | Required | `smtp://` requires STARTTLS; `smtps://` uses direct TLS. Credentials, if used, must be URL-encoded. |
| `EMAIL_FROM` | Optional | Required | Sender address/display name, e.g. `Artex <noreply@example.com>`. Line breaks are rejected. |

Never expose these values through `NEXT_PUBLIC_` variables or include them in logs, screenshots, build output, or Git.

## Security behavior

- Passwords must be 12–128 characters and are hashed by Better Auth.
- Email verification links expire after one hour. A session is issued only after verification when SMTP delivery is enabled.
- Sessions are stored in PostgreSQL, last seven days, refresh periodically, and are checked against the database; cookie session caching is disabled so sign-out revocation is effective.
- Sign-in and sign-up rate limits are stored in PostgreSQL (5/minute and 3/minute respectively). In production, configure the real trusted proxy chain so client IP attribution cannot be spoofed.
- Origin checks remain enabled. Auth cookies use the `artex` prefix and secure cookies in production.
- Workspace pages validate the session on the server. No client-supplied user ID is treated as authorization.
- The connection pool is bounded; production PostgreSQL TLS verifies certificates. Migrations are applied explicitly, never on application startup.

## Current limitations

Password recovery, account administration, multi-user workspaces, and authorization for other product resources are not implemented. NVIDIA credentials and conversation ownership are documented separately in [ADR-003](adr/0003-provider-conversation-security.md). The current schema and session tests are not a substitute for a production security review. Integration tests use PGlite; this environment did not apply the migration to a real PostgreSQL service or send mail through a live SMTP provider.

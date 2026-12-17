# ADR-002: Authentication and PostgreSQL foundation

**Date:** 2026-12-16

**Status:** Accepted

## Scope

Phase 2 adds email/password accounts, server-side sessions, the auth API, configuration checks, SMTP verification support, and the PostgreSQL schema needed by Better Auth. It does not add user-owned product data or any AI provider, tool, SSH, execution, or sandbox integration.

## Decisions

- Use Better Auth with its Drizzle PostgreSQL adapter. Apply versioned migrations explicitly; the application never auto-creates production tables.
- Keep session checks and auth configuration on the server. Protect workspace routes in the server layout; client state is not an authorization boundary.
- Require a 32-character minimum auth secret. Production must use a canonical HTTPS auth origin, certificate-verified PostgreSQL TLS, and explicitly configured trusted proxy IPs/CIDRs. Exact additional trusted origins only; wildcard origins are rejected.
- Enforce same-origin checks, secure production cookies, database-backed session revocation, and persistent auth rate limits (5 sign-in and 3 sign-up attempts per minute per resolved client address).
- Enable email verification when both SMTP settings are present; require them in production. SMTP uses TLS/STARTTLS with certificate validation and bounded timeouts.
- Keep the schema limited to Better Auth user, account, session, verification, and rate-limit tables. Future records must be scoped to a verified user/workspace in the data-access layer.

## Consequences and limits

Local development may omit SMTP and use unverified accounts; the UI labels this local-only. Password reset, account administration, workspace membership, and authorization for product resources are not implemented. The migration and auth flow are tested against PGlite; a real PostgreSQL deployment and live SMTP delivery still need operator verification. See [authentication setup](../authentication.md).

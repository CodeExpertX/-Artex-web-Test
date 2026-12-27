# ADR-002: Authentication and PostgreSQL foundation

**Date:** 2026-12-16

**Status:** Accepted

## Scope

Phase 2 adds email/password accounts, server-side sessions, the auth API, configuration checks, optional SMTP verification support, and the PostgreSQL schema needed by Better Auth. It does not add user-owned product data or any AI provider, tool, SSH, execution, or sandbox integration.

## Decisions

- Use Better Auth with its Drizzle PostgreSQL adapter. Apply versioned migrations explicitly; the application never auto-creates production tables.
- Keep session checks and auth configuration on the server. Protect workspace routes in the server layout; client state is not an authorization boundary.
- Require a 32-character minimum auth secret. Production must use a canonical HTTPS auth origin and certificate-verified PostgreSQL TLS. Trusted proxy IPs/CIDRs are optional but recommended for rate-limit IP attribution. Exact additional trusted origins only; wildcard origins are rejected.
- Enforce same-origin checks, secure production cookies, database-backed session revocation, and persistent auth rate limits (5 sign-in and 3 sign-up attempts per minute per resolved client address).
- Enable email verification when both SMTP settings are present. They are optional in production; without them, users can create an unverified account and sign in immediately. SMTP uses TLS/STARTTLS with certificate validation and bounded timeouts.
- Keep the schema limited to Better Auth user, account, session, verification, and rate-limit tables. Future records must be scoped to a verified user/workspace in the data-access layer.

## Consequences and limits

Basic email/password sign-up can run without SMTP, but email addresses are not verified; enable SMTP verification before opening sign-up broadly to the public. Password reset, account administration, workspace membership, and authorization for product resources are not implemented. The migration and auth flow are tested against PGlite; a real PostgreSQL deployment and live SMTP delivery still need operator verification. See [authentication setup](../authentication.md).

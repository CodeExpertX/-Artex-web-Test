# Production deployment and operations

Artex is a server-rendered Next.js application with PostgreSQL-backed authentication and conversations. Deploy it as a Node.js server; a static export cannot provide the authenticated pages, API routes, migrations, or server-side NVIDIA adapter.

## Preflight configuration

Use a Node.js version compatible with the repository engine (`>=22.12.0`) and install from the lockfile. Configure production secrets in the hosting platform's secret store, not in Git or a public build argument.

```bash
npm ci
npm run deployment:check
```

`deployment:check` loads production-mode `.env*` configuration and applies the same production policy as the application. It validates variable presence and syntax, lists only missing/invalid variable names, and makes **no** PostgreSQL, SMTP, or NVIDIA requests. NVIDIA inference is optional for a deployment. If the deployment is expected to serve model requests, require the operator-managed key and supported model too:

```bash
npm run deployment:check:nvidia
```

The NVIDIA check confirms that the key is present and `NVIDIA_MODEL` is allowlisted. It cannot verify that the key is valid or that NVIDIA is reachable. Neither check prints secret values.

See [authentication and PostgreSQL setup](authentication.md) and [.env.example](../.env.example) for every variable. Production requires a database URL, a unique auth secret, and the canonical HTTPS auth origin. SMTP settings are optional for basic email/password login; configure both SMTP variables to require email verification. Trusted proxy IP/CIDR values are optional but recommended to harden rate-limit IP attribution. NVIDIA is optional; without it, sign-in and saved-history operations remain available but new model requests are disabled.

## Release sequence

Run these steps in a controlled release job before shifting traffic:

```bash
npm run deployment:check
npm run deployment:check:nvidia # if inference is part of this release
npm run db:migrate
npm run build
npm run start
```

Back up PostgreSQL according to the operator's recovery policy before applying migrations. Migrations are explicit and must not run automatically when application instances start. `npm run db:generate` only compares Drizzle schema to migration files; it does not connect to PostgreSQL. CI checks that the committed migration is current.

Keep `DATABASE_URL`, `BETTER_AUTH_SECRET`, `ARTEX_OWNER_ACCESS_CODE`, SMTP credentials, and `NVIDIA_API_KEY` in server-side secret storage. Never give them a `NEXT_PUBLIC_` prefix. If configuring `BETTER_AUTH_TRUSTED_PROXIES`, use only exact proxy addresses supplied by the hosting provider; do not guess broad networks or trust all forwarded headers.

## CI and smoke checks

The GitHub Actions workflow in `.github/workflows/ci.yml` runs `npm ci`, lint, typecheck, the PGlite/mock-based test suite, dependency audit, migration parity, production configuration checks, and a production build. It starts the built Node server and smoke-tests liveness using CI-only placeholder settings; it has no PostgreSQL, SMTP, or NVIDIA credentials and does not connect to those services.

For an already-running production server, run:

```bash
ARTEX_SMOKE_BASE_URL=https://your-artex-host.example npm run smoke:production
```

`GET /api/health` returns a minimal non-cacheable `{"status":"ok"}` response. It is a **liveness** check only: it proves that the Next.js process can serve a route. It intentionally does not report configuration details or probe PostgreSQL, SMTP, NVIDIA, or migration state. A healthy liveness response is not a readiness or end-to-end service check.

For staging, separately verify a real PostgreSQL migration, email verification delivery when enabled, sign-in/sign-out and owner-scoped conversation operations, and an NVIDIA request using operator-managed credentials. Do not add real credentials to CI. No such live dependency check has been run in this workspace.

## Operational notes and limits

- Place a maintained reverse proxy/load balancer in front of the Node server. Configure request-size limits, connection/read timeouts, TLS termination, and forwarding headers according to the host. The application also bounds conversation requests and provider payloads.
- The PostgreSQL pool is bounded to 10 connections per application instance. Include the number of instances and other clients when sizing the database connection limit.
- Conversation history is retained until its owner deletes it. Plan database backups, access controls, and capacity monitoring accordingly; this slice does not add automatic expiration or deletion.
- Rate limits for conversation requests are stored in PostgreSQL. Deployments that need a shared cache or additional distributed coordination should design that separately before scaling beyond the supported topology.
- Use deployment logs and external monitoring for dependency availability. Application errors are sanitized; provider response bodies, API keys, passwords, and prompt text are not written to logs.

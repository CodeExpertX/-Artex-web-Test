# Artex

Artex is a workspace for AI-assisted software work. **Phase 1** established the Next.js/TypeScript foundation, design tokens, responsive shell, navigation, and verification workflow. **Phase 2** builds on that foundation with Better Auth, PostgreSQL-backed sessions, and an NVIDIA-backed conversation slice with user-owned history and deletion.

## Current scope

- Better Auth email/password sessions protect workspace routes on the server.
- Drizzle/PostgreSQL stores authentication records and conversations. Conversation access is scoped to the verified user; messages are deleted with their conversation.
- The NVIDIA NIM adapter runs server-side with an operator-managed `NVIDIA_API_KEY`. The browser cannot choose a provider URL or arbitrary model.
- Prompt text is sent to NVIDIA only when the user submits it. Conversations persist only after a successful provider reply and remain until the user deletes them; history loads in 50-message pages, while only the latest 20 messages are sent as model context.
- File selections remain local and are not sent. Tools/integrations, SSH, code execution, sandboxes, and IDE/Git operations are still out of scope.

## Stack

- Next.js App Router, React, and strict TypeScript
- Tailwind CSS 4 with semantic CSS custom-property design tokens and responsive workspace styles
- Better Auth, Drizzle ORM, and PostgreSQL
- Server-side NVIDIA NIM chat-completions adapter
- Vitest, ESLint, TypeScript checking, and the Next.js production build

Architecture decisions: [Phase 1 foundation](docs/architecture.md), [Phase 2 authentication/PostgreSQL](docs/adr/0002-authentication-postgresql.md), and [NVIDIA/conversation security](docs/adr/0003-provider-conversation-security.md). The proposed [project ownership/security ADR](docs/adr/0004-project-ownership-security.md) is not accepted and does not authorize implementation. Deployment operators should also read the [production deployment guide](docs/deployment.md).

## Local setup

Requirements: Node.js 22.12 or newer, npm, and a PostgreSQL database you control.

```bash
npm install
cp .env.example .env.local
```

Set `DATABASE_URL` and a unique `BETTER_AUTH_SECRET` (at least 32 characters; generate with `openssl rand -base64 32`). Set `NVIDIA_API_KEY` in the server environment to enable model requests; the key is operator-managed and must never use a `NEXT_PUBLIC_` prefix. `NVIDIA_MODEL` defaults to `meta/llama-3.3-70b-instruct` and must be one of the model ids in the server allowlist.

SMTP is optional for local development. If `SMTP_URL` and `EMAIL_FROM` are configured, sign-ups require email verification. Production configuration requires SMTP, an HTTPS auth origin, and trusted reverse-proxy IP/CIDR values; see [docs/authentication.md](docs/authentication.md) and the [deployment guide](docs/deployment.md).

Apply the checked-in migration and start the app:

```bash
npm run db:migrate
npm run dev
```

Open <http://localhost:3000>. Without valid database/auth settings, the sign-in screen explains which settings are missing. Without `NVIDIA_API_KEY`, authenticated users can still view and delete saved conversations, but cannot send prompts.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm audit
```

Auth and conversation integration tests apply the migration to embedded PGlite and cover session issuance/revocation, email verification, origin checks, user ownership, paginated history, deletion cascades, rate limits, and bounded mocked NVIDIA requests/responses. PGlite does not replace verification against a deployed PostgreSQL database. The live NVIDIA endpoint and SMTP service also require separately configured smoke tests.

CI runs these checks without production credentials. For an operator-configured deployment, `npm run deployment:check` validates production environment syntax without connecting to services; append `:nvidia` when the server must serve model requests. `GET /api/health` is a dependency-free liveness endpoint, not a database/provider readiness check. See [docs/deployment.md](docs/deployment.md) for release sequencing and smoke-test limits.

## Project structure

```text
src/app/               App Router pages and API routes, including liveness health
src/components/        Workspace shell, authentication, and conversation UI
src/lib/auth/          Better Auth config, verification mail, sessions, safe redirects
src/lib/conversations/ Request validation, ownership-scoped persistence, rate limits
src/lib/db/            PostgreSQL/Drizzle connection and schema
src/lib/providers/     Server-only NVIDIA NIM adapter
src/lib/security/      Same-origin mutation checks
scripts/               Production config preflight and liveness smoke check
.github/workflows/     Credential-free CI and production smoke verification

drizzle/               Versioned PostgreSQL migration
docs/                  Architecture decisions, security, and deployment notes
```

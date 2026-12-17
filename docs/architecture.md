# ADR-001: Phase 1 application foundation

**Date:** 2026-12-16

**Status:** Accepted

## Context

Artex needs a maintainable starting point for a responsive AI-workspace interface. The first implementation phase is limited to the framework, TypeScript setup, design tokens, shell, navigation, and build/test/lint workflow. Integrations would introduce security and permission requirements that are outside this scaffold.

## Decision

- Use **Next.js App Router**, **React**, and **strict TypeScript** for the web application.
- Use **Tailwind CSS 4** with semantic CSS custom properties for shared design tokens; keep bespoke responsive component styling in the global stylesheet.
- Keep route composition in `src/app`, reusable UI in `src/components`, and navigation metadata/pure helpers in `src/lib`.
- Use **Vitest** for unit tests, **ESLint** for linting, `tsc --noEmit` for type checks, and `next build` for production-build verification.
- Keep Phase 1 interactions local to the browser. The composer and file picker are visual scaffolding, not connected services.

## Scope boundary

Phase 1 did not implement authentication, persistence, AI provider calls, tools or integrations, SSH, code execution, or sandboxes. Each backend capability needs its own security and permission design before implementation.

## Consequences

The shell and navigation were scaffolded without credentials or external services. Phase 2 authentication is separately scoped in [ADR-002](adr/0002-authentication-postgresql.md), and the NVIDIA-backed conversation slice is scoped in [ADR-003](adr/0003-provider-conversation-security.md). Tools, integrations, SSH, code execution, and sandboxes remain deferred until their server-side authorization, secret handling, permission prompts, isolation, and auditing are designed.

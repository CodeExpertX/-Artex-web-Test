# ADR-003: NVIDIA-backed conversations and user-owned history

**Date:** 2026-12-16

**Status:** Accepted

## Decisions

- Use NVIDIA's OpenAI-compatible NIM chat-completions endpoint at the fixed server-side URL `https://integrate.api.nvidia.com/v1/chat/completions`. Do not accept a base URL from the browser or environment; this prevents an SSRF path.
- Use an operator-managed `NVIDIA_API_KEY` from the server secret store/environment. Never accept provider keys in browser forms, return them to the client, or log them. Expose only a configured/not-configured status and an allowlisted model id.
- Configure the model with `NVIDIA_MODEL`; default to `meta/llama-3.3-70b-instruct` and reject model ids outside the server allowlist. Do not let a request body select arbitrary models.
- Require a verified Better Auth session for provider calls and all conversation operations. Derive ownership from the session and include that owner in every query and write; client-supplied user IDs are ignored.
- Persist user/assistant turns only after a successful provider response. Keep history until the owner deletes the conversation; deletion removes its messages through a database cascade. No automatic retention window is applied.
- Bound request size, prompt length, context length, output tokens, provider request/response bytes, assistant output length, timeout, and per-user request rate. Paginate retained conversation history in 50-message pages; send only the latest 20 messages as future model context. Sanitize provider failures and do not log prompt text or upstream response bodies.
- Clearly disclose before sending that the new message and prior conversation context are sent to NVIDIA. Attachments remain local and are not included in model requests.

## Scope and verification

This slice adds conversation persistence and one server-side NVIDIA adapter. It does not add tools, external integrations beyond NVIDIA inference, SSH, code execution, sandboxes, or IDE/Git features. The NVIDIA endpoint/model must be mocked in automated tests; live API availability requires an operator-configured key and a separate smoke test. See [Phase 2 authentication/PostgreSQL](0002-authentication-postgresql.md).

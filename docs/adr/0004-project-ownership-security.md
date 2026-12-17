# ADR-004: User-owned projects and workspace data

**Date:** 2026-12-16

**Status:** Proposed — review and accept before implementation

## Context

The Projects page is currently a placeholder. The application has server-validated Better Auth sessions and user-owned conversations, but it has no persisted project model. Project data can later become a parent for conversations, repository references, instructions, files, or execution contexts, so the ownership boundary and first-slice scope need to be explicit before adding tables or APIs.

## Proposed initial scope

Start with **private project metadata owned by one user**. This proposal does not authorize collaboration, project resources, or execution features.

A project initially contains only:

- an opaque UUID identifier stored in the existing text-ID convention;
- an owner user ID;
- a required display name, 1–100 characters;
- an optional plain-text description, at most 2,000 characters;
- server-generated creation and update timestamps.

Names need not be unique per owner; identifiers, not names, select a project. Project descriptions are display metadata only: they are not automatically added to model prompts or sent to NVIDIA. Do not store repository URLs, filesystem paths, credentials, instructions, files, or other project resources in this first slice.

## Security and ownership decisions (proposed)

1. **One owner, no membership model.** Each project belongs to exactly one Better Auth user. There are no teams, invitations, sharing links, public projects, owner transfers, or collaborator roles in the first slice.
2. **Session-derived identity.** Require a valid server-side Better Auth session for every project read or mutation. Derive `userId` from the session; ignore or reject any client-supplied owner/user identifier. UI visibility is never an authorization check.
3. **Owner filter on every operation.** List, get, update, and delete queries must constrain both the project ID and session owner ID. A project owned by another user and a nonexistent project return the same not-found response. List queries return only the owner's records and are paginated with a fixed server-side page size.
4. **Database-enforced ownership.** The proposed `project.user_id` foreign key references `user.id` with `ON DELETE CASCADE`. Add a unique constraint on `(id, user_id)` so future child tables can use a composite owner-scoped foreign key. Application services must preserve the same invariant; database constraints are defense in depth, not a substitute for authorization checks.
5. **No linked resources initially.** Existing conversations remain independent, user-owned records. Creating, renaming, or deleting a project must not alter conversation history. If a later slice links conversations or other resources to projects, require a separate decision for cross-owner constraints, detach/cascade behavior, migration/backfill, and retention before implementation.
6. **Mutation protection and bounded data.** Validate names and descriptions on the server, reject oversized bodies, apply same-origin checks to writes/deletes, use no-store responses for owner data, and rate-limit project creation/mutation. Render text as text, never as trusted HTML. Do not log names, descriptions, session identifiers, or request bodies.
7. **Owner deletion and account deletion.** An owner may delete a project; in this metadata-only slice that removes only the project row. Deleting the owning user cascades to the project row. Do not add soft-delete retention or automatic project expiration unless separately approved.

## Deferred scope and explicit exclusions

This proposal does not add project memberships, team accounts, public sharing, repository cloning/sync, Git operations, local paths, file uploads, project instructions/prompt injection, secrets, external integrations, tools, SSH, code execution, sandboxes, or agent-task execution. Each future project resource needs its own permission, retention, and audit design. Existing tools/SSH/execution/sandbox exclusions remain in force.

## Required verification before accepting an implementation

- PGlite integration tests apply the migration and prove that each user can list/read/update/delete only their own projects; foreign-owner and missing IDs are indistinguishable.
- Attempted client-supplied `userId` values never change ownership; the service takes ownership only from the validated session.
- Database tests prove project rows require a real owner and are removed by owner-account deletion.
- Route tests cover anonymous access, same-origin mutation checks, bounded/invalid inputs, pagination, rate limits, and generic not-found behavior.
- Tests run without live PostgreSQL, SMTP, or NVIDIA services. A separate staging deployment must verify the PostgreSQL migration and auth/session behavior before release.

## Open decisions before marking this ADR accepted

1. Confirm that the initial project model is owner-only, with no collaborators or shared workspaces.
2. Confirm that the first slice is metadata-only and does not attach conversations to projects. If conversations should be attachable from day one, decide whether deleting a project detaches or deletes those conversations.
3. Confirm the proposed name/description limits and whether duplicate project names per owner are acceptable.

Until those decisions are accepted, keep `/projects` as a clearly labeled placeholder and do not add project tables, routes, or UI mutations.

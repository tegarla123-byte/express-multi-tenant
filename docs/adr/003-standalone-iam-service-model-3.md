# ADR-003: Standalone Multi-App IAM Service (Model 3 / IdAMAN Architecture)

- **Status:** Accepted
- **Date:** 2026-11-26
- **Related Modules / Files:** `apps/iam/`, `packages/iam-client/`, `apps/api/src/tenancy/`, `apps/web/src/app/tenant-provider.tsx`

## Context

Our multi-tenant platform is expected to grow beyond a single business application (`app-tasks`) so additional internal or external apps (e.g., `app-finance`, or apps in separate Git repositories) can share centralized Organizations, Users, and Per-App RBAC — similar to enterprise IAM hubs such as **Pertamina IdAMAN**.

At the same time, we want to keep **single-repository developer experience** while developing the first suite of apps, without paying the future cost of splitting live database tables and foreign keys out of a monolith.

## Decision

Adopt **Model 3 (Microservices at Runtime, Monorepo in Git)**:

1. **Separate Standalone IAM Service (`apps/iam`, port `3001`):**
   - Owns its own Prisma schema and database (`apps/iam/prisma/schema.prisma`) for `Organization`, `Application` (App IDs), `User`, `UserAppMembership`, and `IamAuditLog`.
   - Enforces **3D Access Control**: `(userId, organizationId, appId) -> role & permissions`.
   - Signs short-lived **RS256 Tenant+App Scoped JWTs** (`POST /iam/v1/tokens/exchange`) with `aud = appId` and publishes its public keys at `GET /.well-known/jwks.json`.
2. **Decoupled Business Backend (`apps/api`, port `3000`, `APP_ID=app-tasks`):**
   - Owns ONLY domain tables (`Task`, `AuditLog`) in `apps/api/prisma/schema.prisma` with plain UUID references (`organizationId`, `assigneeId`, `createdById`) — zero SQL foreign keys into IAM tables.
   - Verifies RS256 Scoped JWTs **locally via JWKS** (`@emt/iam-client`), strictly enforcing `aud === APP_ID` and `orgId === X-Org-Id` so tokens minted for `app-finance` can never be replayed against `app-tasks`.
   - Uses `RemoteIamTenantDirectory` (via `@emt/iam-client` with short-TTL caching) for cross-tenant FK validation (e.g., checking whether `assigneeId` is an active member of `(orgId, appId)`).
   - Retains PostgreSQL RLS (`withTenantTransaction`) on all domain tables.
3. **Shared Typed SDK (`packages/iam-client`):**
   - Provides shared types, HTTP client with timeouts + short-TTL cache, and RS256 JWKS verifier so future apps (inside this monorepo or published for external repos) integrate cleanly.

## Alternatives Considered

| Option | Pros | Cons | Why Rejected |
| :--- | :--- | :--- | :--- |
| Keep IAM inside `apps/api` DB (Model 2) | Simplest for 1 app | Requires live DB & FK extraction when App #2 arrives | We explicitly expect multiple `appId` consumers |
| Separate Git repo for `iam` immediately | Strict repo separation from day 1 | Slows early DX, breaks atomic cross-service PRs | Premature until external teams own IAM independently |
| Naive HTTP call to `apps/iam` on every request | Simple to code | Turns `apps/iam` into a latency bottleneck & SPOF | Replaced hot-path calls with RS256 Scoped JWTs + JWKS |

## Consequences

### Positive
- Zero cross-service DB coupling from day one; extracting `apps/iam` to its own Git repository later only requires moving the folder and CI workflow.
- Business apps verify scoped JWTs in ~0.05 ms locally via JWKS (eliminating hot-path IAM bottlenecks even across external repos).
- Same user can cleanly hold different roles per `(organization, appId)` (e.g., `OWNER` in `app-tasks`, `AUDITOR` in `app-finance`).

### Trade-offs & Mitigations
- Short-lived tokens (default 5 minutes) introduce a brief revocation window on non-critical reads; mitigated by keeping TTL short (3–5 min) and calling `/iam/v1/access/check` or listening for revocation events on high-sensitivity actions.
- Local dev runs 3 processes (`dev:iam`, `dev:api`, `dev:web`); mitigated by root workspace scripts and Vite dev proxy routing `/iam` → `:3001` and `/api` → `:3000`.

## Verification

- `apps/iam/src/tests/iam.test.ts` proves 3D `(user, org, appId)` isolation, RS256 JWKS signing/verification, audience rejection, and revocation.
- `apps/api/src/tests/iam-integration.test.ts` proves end-to-end RS256 JWKS verification, cross-app token replay rejection (`app-finance` → `app-tasks` returns `401`), `X-Org-Id` mismatch rejection (`403`), and remote cross-tenant assignee validation (`400`).

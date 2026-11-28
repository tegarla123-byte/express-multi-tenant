# Multi-Tenant Architecture Guide

This document explains how `express-multi-tenant` isolates customer data across organizations and applications (**Model 3 / IdAMAN-style architecture**), structures domain modules, and enforces strict engineering boundaries.

---

## 1. Service Topology (Model 3: Microservices at Runtime, Monorepo in Git)

```mermaid
flowchart TB
    Web["apps/web (React Portal, :5173)"]
    Ext["External Apps / Other Repos (e.g. app-finance, Flutter)"]

    IAM["apps/iam (Standalone IAM Service, :3001)<br/>Owns: Organizations, Applications (App IDs), Users, 3D Memberships, RS256 JWKS"]
    IAMDB[("PostgreSQL: iam_db")]

    API["apps/api (Business App #1, :3000, APP_ID=app-tasks)<br/>Verifies RS256 Scoped JWT locally via JWKS"]
    APIDB[("PostgreSQL: multi_tenant (RLS)")]

    Web -->|"1. Token Exchange (orgId, appId)"| IAM
    Ext -->|"1. Token Exchange (orgId, appId)"| IAM
    IAM --> IAMDB

    Web -->|"2. Bearer Scoped JWT + X-Org-Id"| API
    API -.->|"/.well-known/jwks.json (cached) & cross-tenant FK checks"| IAM
    API --> APIDB
```

- **`apps/iam` (Port `3001`)** owns identity/organization/application data (`apps/iam/prisma/schema.prisma`) and enforces **3D access control**: `(userId, organizationId, appId) -> role & permissions`. It signs short-lived **RS256 Scoped JWTs** (`POST /iam/v1/tokens/exchange`) and publishes public keys at `GET /.well-known/jwks.json`.
- **`apps/api` (Port `3000`, `APP_ID=app-tasks`)** owns ONLY domain data (`apps/api/prisma/schema.prisma`: `Task`, `AuditLog`) with plain UUID references (`organizationId`, `assigneeId`, `createdById`) — zero SQL foreign keys into `apps/iam`'s database.
- **`packages/iam-client`** provides the shared typed `IamHttpClient` (timeouts + short-TTL cache) and `createIamTokenVerifier` (offline RS256 JWKS verification enforcing `aud === APP_ID`).

---

## 2. Multi-Tenancy Model: Shared Schema + Defense in Depth

Inside `apps/api`, every tenant-owned row carries an `organization_id` UUID column protected across **three independent layers**:

```mermaid
flowchart LR
    Req["HTTP Request (Scoped JWT + X-Org-Id)"] --> L1["Layer 1: JWKS / IAM Verification + AsyncLocalStorage"]
    L1 --> L2["Layer 2: Tenant-Scoped Repositories & Services"]
    L2 --> L3["Layer 3: PostgreSQL RLS (SET LOCAL app.current_tenant_id)"]
    L3 --> DB[("PostgreSQL (app_user, NOBYPASSRLS)")]
```

1. **Layer 1 — Request Context (`apps/api/src/tenancy/`)**
   - `createTenantContextMiddleware` verifies the RS256 Scoped JWT locally against `apps/iam`'s JWKS, checks `aud === env.APP_ID` (rejecting tokens issued for other apps like `app-finance`), verifies `X-Org-Id === token.orgId`, and stores `{ tenantId, userId, userEmail, role, permissions, requestId, ipAddress, userAgent }` inside Node.js `AsyncLocalStorage`.
   - In local header mode (`AUTH_MODE=header`), it verifies an `ACTIVE` `(userId, orgId, APP_ID)` membership through `TenantDirectory` (`RemoteIamTenantDirectory` or `InMemoryTenantDirectory` in unit tests).

2. **Layer 2 — Explicit Service & Repository Scoping (`apps/api/src/modules/`)**
   - Services read `tenantId` exclusively from `getTenantContext()` — never from `req.body`.
   - Every repository method requires `organizationId` as an explicit first argument.
   - Cross-tenant foreign keys (e.g., `Task.assigneeId`) are verified against `TenantDirectory.isActiveMember(assigneeId, tenantId)` (backed by `apps/iam` in remote mode).
   - Cross-tenant ID lookups return `404 Not Found` rather than `403 Forbidden` to prevent resource ID enumeration.

3. **Layer 3 — PostgreSQL Row-Level Security (`apps/api/src/infrastructure/database/tenant-transaction.ts`)**
   - `withTenantTransaction` executes `SELECT set_config('app.current_tenant_id', $1, true)` inside a database transaction (`true` = transaction-`LOCAL`, preventing tenant state bleed across pooled connections).
   - Every tenant-owned table enables `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`.
   - The application connects as `app_user` (`NOSUPERUSER NOBYPASSRLS`), provisioned in `infra/postgres/init.sql`.

---

## 3. Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as apps/web or External Client
    participant IAM as apps/iam (:3001)
    participant Express as apps/api Middlewares
    participant Tenant as Tenant Middleware (JWKS)
    participant RBAC as requirePermission
    participant Val as Zod validate()
    participant Svc as Controller -> Service
    participant Repo as Repository + Audit

    Client->>IAM: POST /iam/v1/tokens/exchange { orgId, appId }
    IAM-->>Client: Short-lived RS256 Scoped JWT
    Client->>Express: HTTP Request + Bearer JWT + X-Org-Id
    Express->>Tenant: requestId -> helmet -> cors -> json -> pino-http
    Tenant->>RBAC: Verify RS256 via cached JWKS + aud===APP_ID + AsyncLocalStorage
    RBAC->>Val: Check ctx.permissions
    Val->>Svc: Parse & coerce params/query/body -> pure domain service
    Svc->>Repo: Scoped query + append-only AuditService.record()
    Repo-->>Client: 2xx JSON { data, meta } or RFC 7807 Problem Details
```

---

## 4. Modular Folder Conventions

Code in `apps/api/src/modules/` is organized by **business domain (vertical slices)**, not by global technical folders (`controllers/`, `services/`):

| File | Responsibility | Allowed Dependencies |
| :--- | :--- | :--- |
| `<name>.schema.ts` | Zod request schemas, inferred TS types, Entity & DTO types, `to<Name>Dto()` | `zod`, `common/http/pagination` |
| `<name>.repository.ts` | Persistence queries scoped by `organizationId` | Database/ORM, schema types |
| `<name>.service.ts` | Pure business rules, cross-tenant FK checks, optimistic locking, audit logging | Repository, `TenantContext`, `AuditService`, `AppError` (**NO Express!**) |
| `<name>.controller.ts` | Thin HTTP adapter (`req` -> service -> `sendSuccess`) | Express types, Service, `response.ts` |
| `<name>.routes.ts` | Route definitions wiring `requirePermission`, `validate`, `asyncHandler` | Express `Router`, Controller, Schemas |

### Why Separate `app.ts` and `server.ts`?
- `src/app.ts` exports `createApp(deps)` (and `createIamApp(deps)` in `apps/iam`) with dependency injection and zero network port binding.
- `src/server.ts` boots the HTTP listener and handles graceful `SIGINT`/`SIGTERM` shutdown.
- This allows Supertest tests to run the entire middleware stack in-process in milliseconds.

---

## 5. Authorization (3D Permission-Based RBAC)

Users can hold different roles across both **organizations** and **applications** via `UserAppMembership(userId, organizationId, appId, role, status)`:
- Example: Alice is `OWNER` in `(Acme, app-tasks)`, `MEMBER` in `(Globex, app-tasks)`, and `AUDITOR` in `(Acme, app-finance)`.
- Endpoints always check **permissions** (`requirePermission('tasks:delete')`), never hardcoded roles.

---

## 6. Auditability from Day One

Every mutation calls `auditService.record(...)`:
- Pulls `organizationId`, `actorId`, `actorEmail`, `requestId`, `ipAddress`, and `userAgent` automatically from `AsyncLocalStorage`.
- Stores `beforeState` and `afterState` snapshots with automatic recursive redaction of sensitive keys (`password`, `token`, `secret`, `apiKey`, etc.).
- Append-only by design: exposes `append` and `listByTenant` only (no update/delete APIs, and `REVOKE UPDATE, DELETE` at the PostgreSQL role level).

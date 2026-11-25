# Multi-Tenant Architecture Guide

This document explains how `express-multi-tenant` isolates customer data, structures domain modules, and enforces strict engineering boundaries.

---

## 1. Multi-Tenancy Model: Shared Database + Defense in Depth

We use a **Shared Database, Shared Schema (Normalized + Row-Level Security)** model where every tenant-owned row carries an `organization_id` UUID column. Relying on developers to "remember" `where: { organizationId }` is unsafe, so isolation is enforced across **three independent layers**:

```mermaid
flowchart LR
    Req["HTTP Request (Auth + X-Org-Id)"] --> L1["Layer 1: Tenant Middleware + AsyncLocalStorage"]
    L1 --> L2["Layer 2: Tenant-Scoped Repositories & Services"]
    L2 --> L3["Layer 3: PostgreSQL RLS (SET LOCAL app.current_tenant_id)"]
    L3 --> DB[("PostgreSQL (app_user, NOBYPASSRLS)")]
```

1. **Layer 1 — Request Context (`apps/api/src/tenancy/`)**
   - `createTenantContextMiddleware` authenticates the caller, checks `X-Org-Id`, verifies an `ACTIVE` `Membership` record linking `(userId, organizationId)`, and stores `{ tenantId, userId, userEmail, role, permissions, requestId, ipAddress, userAgent }` inside Node.js `AsyncLocalStorage`.
   - Non-members receive `403 Forbidden` immediately before touching any business logic.

2. **Layer 2 — Explicit Service & Repository Scoping (`apps/api/src/modules/`)**
   - Services read `tenantId` exclusively from `getTenantContext()` — never from `req.body`.
   - Every repository method requires `organizationId` as an explicit first argument.
   - Cross-tenant foreign keys (e.g., `Task.assigneeId`) are verified against `TenantDirectory.isActiveMember(assigneeId, tenantId)`.
   - Cross-tenant ID lookups return `404 Not Found` rather than `403 Forbidden` to prevent resource ID enumeration.

3. **Layer 3 — PostgreSQL Row-Level Security (`apps/api/src/infrastructure/database/tenant-transaction.ts`)**
   - `withTenantTransaction` executes `SELECT set_config('app.current_tenant_id', $1, true)` inside a database transaction (`true` = transaction-`LOCAL`, preventing tenant state bleed across pooled connections).
   - Every tenant-owned table enables `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`.
   - The application connects as `app_user` (`NOSUPERUSER NOBYPASSRLS`), provisioned in `infra/postgres/init.sql`.

---

## 2. Request Lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant Express as Express Middlewares
    participant Tenant as Tenant Middleware
    participant RBAC as requirePermission
    participant Val as Zod validate()
    participant Ctrl as Controller
    participant Svc as Service (Pure Domain)
    participant Repo as Repository + Audit

    Client->>Express: HTTP Request + X-Org-Id
    Express->>Express: requestId -> helmet -> cors -> json -> pino-http
    Express->>Tenant: Verify Auth + Active Membership
    Tenant->>RBAC: Run inside AsyncLocalStorage(TenantContext)
    RBAC->>Val: Check permission matrix
    Val->>Ctrl: Parse & coerce params/query/body
    Ctrl->>Svc: Call pure domain method
    Svc->>Repo: Scoped query + append-only AuditService.record()
    Repo-->>Client: 2xx JSON { data, meta } or RFC 7807 Problem Details
```

---

## 3. Modular Folder Conventions

Code is organized by **business domain (vertical slices)** under `apps/api/src/modules/`, not by global technical folders (`controllers/`, `services/`):

| File | Responsibility | Allowed Dependencies |
| :--- | :--- | :--- |
| `<name>.schema.ts` | Zod request schemas, inferred TS types, Entity & DTO types, `to<Name>Dto()` | `zod`, `common/http/pagination` |
| `<name>.repository.ts` | Persistence queries scoped by `organizationId` | Database/ORM, schema types |
| `<name>.service.ts` | Pure business rules, cross-tenant FK checks, optimistic locking, audit logging | Repository, `TenantContext`, `AuditService`, `AppError` (**NO Express!**) |
| `<name>.controller.ts` | Thin HTTP adapter (`req` -> service -> `sendSuccess`) | Express types, Service, `response.ts` |
| `<name>.routes.ts` | Route definitions wiring `requirePermission`, `validate`, `asyncHandler` | Express `Router`, Controller, Schemas |

### Why Separate `app.ts` and `server.ts`?
- `src/app.ts` exports `createApp(deps)` with dependency injection and zero network port binding.
- `src/server.ts` boots the HTTP listener and handles graceful `SIGINT`/`SIGTERM` shutdown.
- This allows Supertest tests to run the entire middleware stack in-process in milliseconds.

---

## 4. Authorization (Permission-Based RBAC)

Users can hold different roles in different organizations via `Membership(userId, organizationId, role, status)`:
- `OWNER` — Full tenant control
- `ADMIN` — Manage org, members, resources, and audit logs
- `MEMBER` — Read/write standard operational resources (`tasks:write`, `envelopes:write`), cannot delete or read audit logs
- `AUDITOR` — Read-only access including `audit:read`

Endpoints always check **permissions** (`requirePermission('tasks:delete')`), never hardcoded roles, so role policies remain centralized in `apps/api/src/tenancy/permissions.ts`.

---

## 5. Auditability from Day One

Every mutation calls `auditService.record(...)`:
- Pulls `organizationId`, `actorId`, `actorEmail`, `requestId`, `ipAddress`, and `userAgent` automatically from `AsyncLocalStorage`.
- Stores `beforeState` and `afterState` snapshots with automatic recursive redaction of sensitive keys (`password`, `token`, `secret`, `apiKey`, etc.).
- Append-only by design: exposes `append` and `listByTenant` only (no update/delete APIs, and `REVOKE UPDATE, DELETE` at the PostgreSQL role level).

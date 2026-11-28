# ADR-002: Multi-Tenancy Strategy, RBAC & PostgreSQL Row-Level Security

- **Status:** Accepted *(Extended by [ADR-003](./003-standalone-iam-service-model-3.md) for standalone Model 3 IAM)*
- **Date:** 2026-11-25
- **Related Modules / Files:** `apps/api/src/tenancy/`, `apps/api/src/infrastructure/database/tenant-transaction.ts`, `infra/postgres/init.sql`, `apps/api/prisma/schema.prisma`

## Context

In a B2B SaaS platform handling organizational tasks, configurable forms, and signed document envelopes, a cross-tenant data leak is a catastrophic incident. We need tenant isolation that is enforced **by design**, works cleanly with a normalized PostgreSQL + Prisma schema, supports users belonging to multiple organizations with different roles, and produces an immutable audit trail.

## Decision

Adopt **Shared Database + Shared Schema with Defense-in-Depth Isolation**:

1. **Layer 1 (`AsyncLocalStorage` + Membership Verification)**: `createTenantContextMiddleware` authenticates the user, reads `X-Org-Id`, verifies an `ACTIVE` `Membership` row for `(userId, orgId)`, and binds `TenantContext` for the request lifecycle.
2. **Layer 2 (Repository Scoping + Cross-Tenant FK Checks)**: Every repository method requires `organizationId` explicitly. Cross-tenant resource lookups return `404 Not Found` (preventing ID enumeration). Cross-tenant references (such as `assigneeId`) are verified to be active members of the active tenant.
3. **Layer 3 (PostgreSQL RLS)**: Every tenant-owned table enables `ENABLE` and `FORCE ROW LEVEL SECURITY` scoped by `current_setting('app.current_tenant_id', true)::uuid`. Transactions set the tenant via `set_config('app.current_tenant_id', $1, true)` (`LOCAL` to the transaction). The runtime DB role (`app_user`) has `NOSUPERUSER NOBYPASSRLS`.
4. **Permission-Based RBAC**: Map `TenantRole` (`OWNER`, `ADMIN`, `MEMBER`, `AUDITOR`) to granular permissions in `src/tenancy/permissions.ts` and guard routes via `requirePermission(...)`.
5. **Append-Only Audit Log**: Every create/update/delete writes an immutable `AuditLog` with redacted `beforeState`/`afterState` and request metadata.

## Alternatives Considered

| Option | Pros | Cons | Why Rejected |
| :--- | :--- | :--- | :--- |
| Database-per-Tenant | Strong physical isolation | High RDS cost, complex migrations & pooling across hundreds of orgs | Overkill and operationally expensive for SaaS growth |
| Schema-per-Tenant | Separate tables per org | Prisma migration orchestration & PgBouncer pooling degrade at scale | Poor fit for "normalised multi-tenant schema" requirement |
| Application-only `WHERE organization_id = ?` | Simplest setup | A single forgotten `where` clause leaks data across tenants | Fails Defense-in-Depth standard |

## Consequences

### Positive
- Even a buggy query or raw SQL call cannot read or mutate another tenant's rows when PostgreSQL RLS is active.
- Users cleanly switch between multiple organizations with distinct roles per tenant.
- Composite indexes with `organization_id` first keep queries fast as tenant count grows.

### Trade-offs & Mitigations
- Developers must use `withTenantTransaction` (transaction-`LOCAL` `set_config`) rather than session-level `SET` to avoid connection-pool leakage; enforced via helper abstraction and the `multi-tenant-security-audit` skill.
- Background workers (BullMQ) lack HTTP headers and must carry `organizationId` explicitly in job payloads.

## Verification

- Automated Supertest isolation suite (`apps/api/src/tests/tenant-isolation.test.ts`) validates cross-tenant `GET`/`PATCH`/`DELETE` protection (`404`), unauthorized org headers (`403`), RBAC permission enforcement, cross-tenant FK rejection, and audit log redaction.

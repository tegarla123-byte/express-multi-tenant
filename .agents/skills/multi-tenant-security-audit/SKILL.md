---
name: multi-tenant-security-audit
description: >-
  Use this skill when reviewing code, pull requests, endpoints, or database queries
  for multi-tenant data leaks, broken RBAC authorization, PostgreSQL RLS bypasses,
  or audit logging gaps.
---

# Multi-Tenant Security Audit Runbook

Execute this systematic audit whenever reviewing new modules, endpoints, migrations, or background workers.

## Audit Checklist

### 1. Tenant & Application (`appId`) Trust Boundary
- [ ] Every tenant-scoped route in `apps/api/src/routes/v1.routes.ts` is mounted behind `tenantScoped` (`createTenantContextMiddleware`).
- [ ] RS256 Scoped IAM JWTs are verified against `apps/iam`'s JWKS enforcing **both** `aud === env.APP_ID` and `appId === env.APP_ID` (tokens from `app-finance` must never work on `app-tasks`).
- [ ] If `X-Org-Id` is sent alongside a Scoped JWT, `X-Org-Id` MUST match `claims.orgId` (mismatch returns `403`).
- [ ] In header mode, `X-Org-Id` is never trusted without checking an `ACTIVE` 3D `(userId, organizationId, appId)` membership via `TenantDirectory` / `apps/iam`.
- [ ] Client request payloads (`req.body`, `req.query`, `req.params`) NEVER override `organizationId`; services exclusively source `tenantId` from `getTenantContext()`.
- [ ] Production config forbids `AUTH_MODE=header` and `IAM_MODE=local` (`apps/api/src/config/env.ts`, `apps/iam/src/config/env.ts`).
- [ ] `apps/api/prisma/schema.prisma` contains NO direct SQL foreign keys into `apps/iam`'s database tables.

### 2. Query & Repository Isolation
- [ ] Every repository method for tenant-owned tables takes `organizationId` explicitly and filters on it (`findMany`, `findFirst`, `update`, `delete`).
- [ ] Cross-tenant resource lookups return `404 Not Found` (never `403 Forbidden`, which leaks resource existence).
- [ ] Cross-tenant foreign keys (e.g., `assigneeId`, `formVersionId`, `envelopeId`) are verified to belong to the active `tenantId` before linking.
- [ ] Raw SQL / Prisma queries run inside `withTenantTransaction` using `set_config('app.current_tenant_id', $1, true)` (`LOCAL`, never session-wide `SET`).
- [ ] Runtime PostgreSQL role (`app_user`) has `NOSUPERUSER` and `NOBYPASSRLS`.

### 3. Authorization (RBAC)
- [ ] Every route declares `requirePermission('<resource>:<action>')`.
- [ ] No hardcoded `role === 'ADMIN'` checks scattered inside services or controllers.
- [ ] Read-only roles (`AUDITOR`) cannot trigger write/delete routes; `MEMBER` cannot trigger admin/delete/publish routes.

### 4. Audit Trail & Secret Hygiene
- [ ] All create, update, and delete operations invoke `auditService.record(...)`.
- [ ] No sensitive fields (`password`, `token`, `secret`, `apiKey`, `authorization`) are logged or stored unredacted in `audit_logs`.
- [ ] Audit logs remain append-only (no `PATCH` or `DELETE` routes or repository mutation methods).
- [ ] Error responses follow RFC 7807 and never expose stack traces or raw Prisma errors in production.

### 5. Async Jobs & Background Workers (When Present)
- [ ] Every BullMQ job payload includes `organizationId` and executes inside `runWithTenantContext` / `withTenantTransaction`.
- [ ] Job handlers are idempotent (deterministic `jobId` + DB uniqueness guard).

## Reporting Format

Report findings ordered by severity:
1. **Critical** — Cross-tenant read/write leak, auth bypass, RLS bypass.
2. **High** — Missing `requirePermission`, cross-tenant FK injection, unredacted secrets.
3. **Medium** — Missing optimistic locking, missing audit entry, `403` instead of `404` enumeration.
4. **Low** — Missing DTO mapper, missing composite index with `organizationId` first.

For each finding include exact `file:line`, exploit scenario, and concrete fix.

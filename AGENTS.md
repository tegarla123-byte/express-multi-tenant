# AGENTS.md — Engineering Rules for AI Agents

This repository (`express-multi-tenant`) is a modular, production-oriented multi-tenant Express + TypeScript SaaS backend. Follow these rules strictly on every task.

## Quick Commands

Run from repository root (`D:\LEARN\express-multi-tenant`):

```bash
npm run dev              # Start API in watch mode (tsx)
npm run check            # Full verification: typecheck + lint + test + build
npm run typecheck        # TypeScript strict check (no emit)
npm run lint             # ESLint check across apps/api/src
npm run test             # Vitest unit & Supertest integration tests
npm run prisma:validate  # Validate apps/api/prisma/schema.prisma
```

Always run `npm run check` after making code changes and confirm 0 errors before finishing.

## Repository Layout

- `apps/api/src/config/` — Fail-fast Zod env (`env.ts`) and structured Pino logger (`logger.ts`).
- `apps/api/src/common/` — `AppError` hierarchy, RFC 7807 response helpers, cursor pagination, and generic Express middlewares (`request-id`, `http-logger`, `validate`, `error-handler`, `not-found`).
- `apps/api/src/tenancy/` — `AsyncLocalStorage` `TenantContext`, RBAC permission matrix, `createTenantContextMiddleware`, `requirePermission`, and `TenantDirectory`.
- `apps/api/src/infrastructure/` — Database RLS helper (`withTenantTransaction`) and append-only `AuditService` with secret redaction.
- `apps/api/src/modules/<domain>/` — Vertical feature slices. Each domain owns `<name>.schema.ts`, `<name>.repository.ts`, `<name>.service.ts`, `<name>.controller.ts`, and `<name>.routes.ts`.
- `apps/api/src/routes/v1.routes.ts` — Central mount point for `/api/v1/*` routes.
- `apps/api/src/app.ts` vs `server.ts` — Keep Express wiring in `createApp()` (`app.ts`) and HTTP listen/shutdown in `server.ts` so Supertest tests run without binding ports.
- `apps/api/prisma/schema.prisma` — Normalized PostgreSQL schema (`snake_case` in DB via `@map`/`@@map`).
- `docs/` — Architecture, API conventions, testing guide, ADRs (`docs/adr/`), and learning roadmap (`docs/senior-roadmap.md`).
- `.agents/skills/` — On-demand procedural skills for repeatable tasks.

## Non-Negotiable Architecture Rules

1. **Tenant Isolation (Defense in Depth)**
   - Never trust `X-Org-Id` or `organizationId` from request headers/body/params without verifying an `ACTIVE` membership for `(userId, organizationId)`.
   - Never accept `organizationId` from client payloads when creating/updating tenant resources; always read `tenantId` from `getTenantContext()` (`AsyncLocalStorage`).
   - Every repository method on a tenant-owned resource MUST take `organizationId` as an explicit parameter and filter by it.
   - When using PostgreSQL/Prisma, wrap tenant queries inside `withTenantTransaction` (`set_config('app.current_tenant_id', $1, true)` — transaction-`LOCAL`, never session-level `SET`), and never connect the runtime app with a `SUPERUSER` or `BYPASSRLS` role.
   - Accessing a resource ID owned by another tenant MUST return `404 Not Found`, never `403 Forbidden` (prevents resource ID enumeration).
   - Validate cross-tenant foreign keys (e.g., `assigneeId` must be an active member of the current `organizationId`).

2. **Layer Boundaries**
   - **Routes** (`*.routes.ts`): Wire `requirePermission(...)`, `validate(...)`, and `asyncHandler(...)` only.
   - **Controllers** (`*.controller.ts`): Thin HTTP adapters only. No business rules, no direct DB access, no `try/catch` boilerplate.
   - **Services** (`*.service.ts`): Pure business logic. **MUST NOT import Express (`Request`, `Response`, `NextFunction`).**
   - **Repositories** (`*.repository.ts`): Data persistence only, strictly scoped by `organizationId`.
   - **Schemas** (`*.schema.ts`): Zod single source of truth + explicit DTO mappers (`to<Entity>Dto`). Never return raw database entities directly.

3. **RBAC & Security**
   - Guard every tenant route with `requirePermission('<resource>:<action>')`. Never hardcode `if (role === 'ADMIN')` inside controllers or services.
   - Never use `console.log` (enforced by ESLint `no-console`). Use `logger` from `src/config/logger.ts`.
   - Never leak stack traces or raw DB errors to clients; throw `AppError` subclasses so `errorHandlerMiddleware` returns RFC 7807 `application/problem+json`.

4. **Auditability & Concurrency**
   - Record an append-only audit entry via `auditService.record(...)` on every create, update, and delete mutation, capturing `beforeState` and `afterState` (redaction happens automatically in `AuditService`).
   - Use optimistic locking (`version` integer check -> `409 Conflict` on mismatch) for mutable collaborative records like `Task`.
   - Store all timestamps in UTC (`TIMESTAMPTZ` / ISO-8601 UTC strings).

5. **API Contracts (Web + Flutter Compatibility)**
   - Version all business endpoints under `/api/v1/...`.
   - Use cursor-based pagination (`cursor`, `limit`, `nextCursor`, `hasMore`) for list endpoints.
   - Keep responses backward-compatible: adding optional fields is safe; renaming/removing fields or changing types is breaking.

6. **ESM & TypeScript Strictness**
   - `tsconfig.json` enforces `strict: true`, `noUncheckedIndexedAccess: true`, and `NodeNext` ESM resolution.
   - Always include `.js` extensions on relative imports (e.g., `import { env } from '../config/env.js';`).

## Workspace Skills (Activate On Demand)

When a task matches one of these workflows, read its `SKILL.md` before writing code:

| Skill | Path | Use When |
| :--- | :--- | :--- |
| `add-tenant-module` | `.agents/skills/add-tenant-module/SKILL.md` | Adding a new tenant-scoped domain module (e.g., forms, envelopes, schedules) |
| `multi-tenant-security-audit` | `.agents/skills/multi-tenant-security-audit/SKILL.md` | Reviewing code/PRs for cross-tenant leaks, RBAC gaps, RLS issues, or audit gaps |
| `prisma-rls-migration` | `.agents/skills/prisma-rls-migration/SKILL.md` | Adding/changing Prisma models, composite indexes, or PostgreSQL RLS migration SQL |
| `write-adr` | `.agents/skills/write-adr/SKILL.md` | Recording an architectural decision in `docs/adr/` |

---
name: add-tenant-module
description: >-
  Use this skill when adding a new tenant-scoped domain module or resource
  (such as forms, document envelopes, schedules, or projects) to apps/api/src/modules/.
  Ensures consistent vertical slice structure, Zod validation, RBAC permissions,
  AsyncLocalStorage tenant isolation, audit logging, and integration tests.
---

# Add a Tenant-Scoped Express Module

Follow this procedure whenever you create a new feature domain under `apps/api/src/modules/<domain>/`.
Refer to `apps/api/src/modules/tasks/` as the live canonical example and
[references/module-template.md](./references/module-template.md) for boilerplate templates.

## Steps

1. **Define Permissions (Both API & IAM)**
   - Add granular permissions (`<domain>:read`, `<domain>:write`, `<domain>:delete`, or custom actions like `forms:publish`) to `PERMISSIONS` and `ROLE_PERMISSIONS` in `apps/api/src/tenancy/permissions.ts`.
   - Also grant those permissions to the matching roles for `app-tasks` inside `apps/iam/src/directory/iam-directory.ts` (`APP_ROLE_PERMISSIONS['app-tasks']`) so RS256 Scoped JWTs issued by `apps/iam` include them.

2. **Create the Vertical Slice Directory**
   Create `apps/api/src/modules/<domain>/` with these 5 files:
   - `<name>.schema.ts` — Zod schemas for `params`, `query` (extending `cursorPaginationQuerySchema`), `body`, inferred types, entity interface, explicit DTO interface, and `to<Name>Dto()` mapper.
   - `<name>.repository.ts` — Repository interface + implementation where **every method takes `organizationId: string` as its first argument** and enforces tenant filtering.
   - `<name>.service.ts` — Pure business logic (**no Express imports**):
     - Read `{ tenantId, userId }` via `getTenantContext()`.
     - Validate any referenced foreign keys belong to the same `tenantId`.
     - Return `NotFoundError` (`404`) if a resource does not exist in `tenantId` (never `403`).
     - Enforce optimistic locking (`version` -> `ConflictError` `409`) if concurrently editable.
     - Record `auditService.record(...)` on create, update, and delete mutations.
   - `<name>.controller.ts` — Thin Express adapter invoking the service and returning `sendSuccess(...)` or `204`.
   - `<name>.routes.ts` — Express `Router` wiring `requirePermission(...)`, `validate(...)`, and `asyncHandler(...)` on every endpoint.

3. **Wire Dependency Injection, Routing & OpenAPI**
   - Add the repository to `AppDependencies` in `apps/api/src/app.ts` and `V1RouterDependencies` in `apps/api/src/routes/v1.routes.ts`.
   - Mount the router under `tenantScoped` in `apps/api/src/routes/v1.routes.ts`:
     ```ts
     router.use('/<plural-resource>', tenantScoped, create<Name>Router(controller));
     ```
   - Register the new routes and Zod schemas (`z.toJSONSchema(...)`) in `apps/api/src/docs/openapi.ts` so `/docs` and `/openapi.json` stay in sync for React Web & Flutter clients.

4. **Update Prisma Schema (if DB-backed)**
   - If the resource is persisted in PostgreSQL, also activate the `prisma-rls-migration` skill to add the model with `organizationId` first in composite indexes and RLS policies.

5. **Write Mandatory Tenant Isolation & RBAC Tests**
   Add integration tests in `apps/api/src/tests/<domain>.test.ts` verifying at minimum:
   - Tenant A list never includes Tenant B records.
   - Tenant A `GET / PATCH / DELETE` on Tenant B's ID returns `404` and leaves Tenant B data intact.
   - Non-member sending `X-Org-Id: <tenantB>` receives `403`.
   - Lower-privilege role (e.g., `AUDITOR` or `MEMBER`) receives `403` on restricted actions.
   - Invalid payload returns RFC 7807 `400` with `errors[]`.
   - Mutations create tenant-scoped audit log entries.

## Validation

Run from the repository root:

```bash
npm run check
```

Verify TypeScript typecheck, ESLint (`no-console`, strict types), all Vitest tests, and `tsc` build pass with 0 errors.

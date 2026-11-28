# Testing Guide

Tests run with **Vitest** (plus **Supertest** on backends and **React Testing Library** on `apps/web`) across all workspaces without requiring external infrastructure.

## Running Tests

```bash
npm test              # Run all suites (apps/iam + apps/api + apps/web)
npm run test:iam      # Run standalone IAM tests
npm run test:api      # Run Business API unit, isolation & Model 3 JWKS tests
npm run test:web      # Run React Portal tests
npm run check         # Full verification: typecheck + lint + test + build
```

## Mandatory Test Categories for Every Tenant Module

Whenever you add a new module (e.g., `forms`, `envelopes`, `schedules`), include an integration test file under `apps/api/src/tests/` covering all 6 scenarios:

1. **Cross-Tenant List Isolation**
   - Records created under Tenant A never appear in Tenant B's `GET /api/v1/<resource>`.
2. **Cross-Tenant Single-Resource Protection (`404`, never `403`)**
   - Tenant B calling `GET`, `PATCH`, or `DELETE` with Tenant A's resource ID returns `404 Not Found` and leaves Tenant A's record untouched.
3. **Membership & Token Scope Verification (`401` / `403`)**
   - An authenticated user sending `X-Org-Id` for an organization they do not belong to receives `403 Forbidden`.
   - A valid RS256 JWT minted for a different `appId` (e.g., `app-finance`) is rejected (`401`); an `X-Org-Id` mismatching the JWT's `orgId` is rejected (`403`).
4. **RBAC Permission Enforcement (`403`)**
   - Verify lower-privilege roles (`AUDITOR`, `MEMBER`) are blocked from restricted mutations (`DELETE`, `audit:read`, `forms:publish`, etc.).
5. **Input Validation & Concurrency (`400` & `409`)**
   - Invalid payloads return RFC 7807 `400` with `errors[]`.
   - Stale `version` on `PATCH` returns `409 Conflict`.
   - Cross-tenant foreign keys (e.g., assigning a user from Org B to a task in Org A) return `400 Bad Request`.
6. **Audit Trail & Redaction**
   - Every create, update, and delete writes an append-only audit entry scoped to the active tenant with `beforeState`/`afterState` and redacted sensitive fields.

## Reference Test Suites

- `apps/iam/src/tests/iam.test.ts` — 3D `(user, org, appId)` isolation, RS256 JWKS signing/verification, audience rejection, and revocation.
- `apps/api/src/tests/iam-integration.test.ts` — Live HTTP + RS256 JWKS contract between `apps/api` and remote IAM (cross-app replay rejection, `X-Org-Id` mismatch, remote assignee check).
- `apps/api/src/tests/health.test.ts` — Liveness, readiness failure (`503`), `X-Request-Id` propagation, RFC 7807 404.
- `apps/api/src/tests/tenant-isolation.test.ts` — Full multi-tenant isolation, RBAC matrix, optimistic locking, cursor pagination, and audit log redaction tests.
- `apps/web/src/tests/org-switcher.test.tsx` & `apps/web/src/tests/can.test.tsx` — Client-side TanStack Query `queryClient.clear()` isolation and `<Can>` RBAC visibility tests.

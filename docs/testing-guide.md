# Testing Guide

Tests run with **Vitest** and **Supertest** against the real Express middleware pipeline (`createApp(deps)`) without opening network ports.

## Running Tests

```bash
npm test              # Run full test suite once
npm run test:watch    # Watch mode during development
npm run check         # Typecheck + Lint + Test + Build
```

## Mandatory Test Categories for Every Tenant Module

Whenever you add a new module (e.g., `forms`, `envelopes`, `schedules`), include an integration test file under `apps/api/src/tests/` covering all 6 scenarios:

1. **Cross-Tenant List Isolation**
   - Records created under Tenant A never appear in Tenant B's `GET /api/v1/<resource>`.
2. **Cross-Tenant Single-Resource Protection (`404`, never `403`)**
   - Tenant B calling `GET`, `PATCH`, or `DELETE` with Tenant A's resource ID returns `404 Not Found` and leaves Tenant A's record untouched.
3. **Membership Verification (`403`)**
   - An authenticated user sending `X-Org-Id` for an organization they do not belong to receives `403 Forbidden`.
4. **RBAC Permission Enforcement (`403`)**
   - Verify lower-privilege roles (`AUDITOR`, `MEMBER`) are blocked from restricted mutations (`DELETE`, `audit:read`, `forms:publish`, etc.).
5. **Input Validation & Concurrency (`400` & `409`)**
   - Invalid payloads return RFC 7807 `400` with `errors[]`.
   - Stale `version` on `PATCH` returns `409 Conflict`.
   - Cross-tenant foreign keys (e.g., assigning a user from Org B to a task in Org A) return `400 Bad Request`.
6. **Audit Trail & Redaction**
   - Every create, update, and delete writes an append-only audit entry scoped to the active tenant with `beforeState`/`afterState` and redacted sensitive fields.

## Reference Test Suites

- `apps/api/src/tests/health.test.ts` — Liveness, readiness failure (`503`), `X-Request-Id` propagation, RFC 7807 404.
- `apps/api/src/tests/tenant-isolation.test.ts` — Full multi-tenant isolation, RBAC matrix, optimistic locking, cursor pagination, and audit log redaction tests.

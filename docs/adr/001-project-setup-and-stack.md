# ADR-001: Project Setup, Modular Structure & Core Stack

- **Status:** Accepted
- **Date:** 2026-11-25
- **Related Modules / Files:** `package.json`, `apps/api/tsconfig.json`, `apps/api/src/app.ts`, `docker-compose.yml`

## Context

We are building a multi-tenant B2B SaaS backend (`express-multi-tenant`) that must scale to 40+ endpoints, serve both a React web portal and a Flutter mobile app, support background workers (BullMQ), and remain easy for both human engineers and AI coding agents to extend safely.

## Decision

1. **Workspace-Ready Layout (`apps/api`)**: Organize the backend inside `apps/api/` using npm workspaces so `apps/web` (React) and `packages/shared` (shared Zod contracts) can be added later without restructuring the repository. Root `package.json` exposes convenience scripts (`npm run dev`, `npm run check`, `npm test`).
2. **Vertical Slice Modular Architecture**: Organize `apps/api/src/modules/<domain>/` by business domain (`schema`, `repository`, `service`, `controller`, `routes`) rather than global technical folders. Keep `service` layers free of Express imports.
3. **Core Stack**:
   - **Express + TypeScript (Strict + `noUncheckedIndexedAccess`)**
   - **Zod** as single source of truth for env config and request validation
   - **Pino + `pino-http`** for structured JSON logging with correlation `X-Request-Id` and secret redaction
   - **RFC 7807 Problem Details** (`application/problem+json`) for uniform client error handling
   - **Vitest + Supertest** testing `createApp(deps)` in-process
   - **Docker Compose** for local parity (PostgreSQL 16, Redis 7, MinIO, Mailpit)

## Alternatives Considered

| Option | Pros | Cons | Why Rejected |
| :--- | :--- | :--- | :--- |
| Flat `controllers/` + `services/` folders | Familiar from small tutorials | Degrades quickly past 10+ resources; poor domain ownership | Hard to navigate and test modularly |
| NestJS from day one | Built-in DI and decorators | Target codebase explicitly specifies Express + Prisma + BullMQ + Zod | Express modular foundation matches requirement; NestJS explored separately in Roadmap Module 07 |
| Single root `src/` without workspaces | Slightly fewer config files | Requires moving all files when adding `apps/web` | Workspace layout costs almost nothing upfront |

## Consequences

### Positive
- Every feature lives in one self-contained folder that humans and AI agents can understand in minutes.
- Separating `app.ts` from `server.ts` makes Supertest integration tests fast and deterministic.
- `npm run check` provides a single verification gate for CI and AI agents.

### Trade-offs & Mitigations
- Explicit dependency wiring in `app.ts` and `v1.routes.ts` requires a few extra lines per module; mitigated by the `add-tenant-module` AI skill and reference `tasks` module.

## Verification

- `npm run check` verifies strict TypeScript compilation, ESLint (`no-console`), Vitest suite, and production build.
- `npm run prisma:validate` validates the PostgreSQL schema.

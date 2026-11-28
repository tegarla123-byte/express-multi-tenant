# Express Multi-Tenant SaaS Backend

A production-oriented **Express + TypeScript + Zod + Prisma** multi-tenant SaaS backend built with a clean modular folder structure, Defense-in-Depth tenant isolation, RBAC, append-only audit logging, RFC 7807 error handling, and **AI-ready documentation & skills** (`AGENTS.md` + `.agents/skills/`).

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Run the Full Verification Suite (Zero Infrastructure Required)
```bash
npm run check
```
This runs TypeScript type-checking, ESLint, Vitest + Supertest integration tests (including tenant isolation, RBAC, optimistic locking, and audit redaction), and the production build.

### 3. Run the IAM Service, Business API & React Admin Portal Locally
```bash
cp .env.example .env
npm run dev:iam   # Terminal 1 -> Standalone IAM service (port 3001, JWKS + 3D RBAC)
npm run dev:api   # Terminal 2 -> Business API (port 3000, APP_ID=app-tasks)
npm run dev:web   # Terminal 3 -> React Admin Portal (port 5173, proxies /iam -> :3001, /api -> :3000)
```
Open `http://localhost:5173` — the portal exchanges a real RS256 Scoped JWT with `apps/iam` for `(user, org, app-tasks)` and sends `Authorization: Bearer <jwt>` + `X-Org-Id` to `apps/api`.

### 4. Try Multi-Tenant & Multi-App Requests Locally
In local `AUTH_MODE=header`, use the seeded demo identities (`user-alice`, `user-bob`, `user-auditor`, `user-charlie`), organizations (`org-acme`, `org-globex`), and registered applications (`app-tasks`, `app-finance`):

```bash
# 1. List registered applications in apps/iam
curl http://localhost:3001/iam/v1/applications

# 2. Exchange a short-lived RS256 Scoped JWT for Alice in (org-acme, app-tasks)
curl -X POST http://localhost:3001/iam/v1/tokens/exchange \
  -H "Content-Type: application/json" \
  -H "X-User-Id: user-alice" \
  -d '{"organizationId":"org-acme","appId":"app-tasks"}'

# 3. Inspect apps/iam's public JWKS used by apps/api (and any external repo)
curl http://localhost:3001/.well-known/jwks.json

# 4. Create a task in apps/api using the RS256 Bearer token from step 2
curl -X POST http://localhost:3000/api/v1/tasks \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <SCOPED_JWT>" \
  -H "X-Org-Id: org-acme" \
  -d '{"title":"Prepare Q4 audit report","assigneeId":"user-bob"}'
```

### 5. Optional: Start Local Infrastructure (PostgreSQL 16 + Redis 7 + MinIO + Mailpit)
```bash
docker compose up -d
```
PostgreSQL automatically provisions a least-privilege `app_user` (`NOSUPERUSER NOBYPASSRLS`) via [`infra/postgres/init.sql`](./infra/postgres/init.sql) so Row-Level Security is always enforced.

---

## Folder Structure

```text
express-multi-tenant/
├── AGENTS.md                        # Always-on rules for AI coding agents
├── CLAUDE.md                        # Claude Code entry point referencing AGENTS.md
├── docker-compose.yml               # Postgres 16, Redis 7, MinIO (S3), Mailpit (SMTP)
├── infra/postgres/init.sql          # Non-superuser app_user for PostgreSQL RLS
├── .agents/skills/                  # Progressive-disclosure AI runbooks
│   ├── add-tenant-module/           # Scaffold new tenant-scoped Express modules
│   ├── add-web-feature/             # Scaffold new multi-tenant React features
│   ├── multi-tenant-security-audit/ # Audit PRs for cross-tenant & RBAC bugs
│   ├── prisma-rls-migration/        # Normalized snake_case tables + Postgres RLS SQL
│   └── write-adr/                   # Architecture Decision Record workflow
├── docs/
│   ├── architecture.md              # Multi-tenant architecture & layer boundaries
│   ├── api-conventions.md           # REST v1, RFC 7807, cursor pagination, Flutter compat
│   ├── testing-guide.md             # Testing pyramid & isolation test standards
│   ├── ai-workflow.md               # Prompting guide & templates for future AI tasks
│   ├── adr/                         # Architecture Decision Records
│   ├── requirement.md               # Target product & role requirements
│   └── senior-roadmap.md            # Step-by-step roadmap & progress tracker
└── packages/
│   └── iam-client/                  # Shared typed IAM SDK + RS256 JWKS token verifier
└── apps/
    ├── iam/                         # Standalone Model 3 IAM service (port 3001, 3D RBAC, JWKS)
    │   ├── prisma/schema.prisma     # Dedicated IAM DB (Organization, Application, User, UserAppMembership)
    │   └── src/
    │       ├── crypto/              # RS256 keypair manager & JWT signer
    │       ├── directory/           # 3D (userId, orgId, appId) membership store
    │       ├── routes/              # /.well-known/jwks.json & /iam/v1/*
    │       └── tests/               # 3D isolation, JWKS verification & revocation tests
    ├── api/                         # Business App #1 (port 3000, APP_ID=app-tasks)
    │   ├── prisma/schema.prisma     # Domain-only DB (Task, AuditLog — no cross-service SQL FKs)
    │   └── src/
    │       ├── app.ts / server.ts   # Express app factory + graceful shutdown
    │       ├── config/              # Zod env validation + Pino structured logger
    │       ├── common/              # AppError, RFC 7807, pagination, middlewares
    │       ├── tenancy/             # AsyncLocalStorage context, RemoteIamTenantDirectory, JWKS middleware
    │       ├── infrastructure/      # Postgres RLS tx helper, append-only AuditService
    │       ├── modules/             # Domain vertical slices (health, organizations, tasks, audit)
    │       ├── routes/v1.routes.ts  # Central /api/v1 route mounting
    │       └── tests/               # Tenant-isolation & Model 3 cross-service JWKS tests
    └── web/                         # React Admin Portal (port 5173)
        └── src/
            ├── app/                 # TenantProvider (IAM token exchange + cache flush), ErrorBoundary, App
            ├── lib/                 # Typed API client (Bearer JWT + X-Org-Id) + RFC 7807 parser
            ├── components/          # OrgSwitcher, <Can> RBAC guard, ProblemBanner
            ├── features/            # Feature slices (tasks, audit) using TanStack Query + RHF + Zod
            └── tests/               # React Testing Library cache isolation & RBAC tests
```

---

## Documentation Index

- **[Architecture Guide](./docs/architecture.md)** — Defense-in-Depth multi-tenancy, request lifecycle, and strict layer boundaries.
- **[API Conventions](./docs/api-conventions.md)** — RFC 7807 errors, cursor pagination, optimistic locking, and Flutter backward compatibility.
- **[Testing Guide](./docs/testing-guide.md)** — How to write tenant isolation, RBAC, and concurrency tests.
- **[AI Workflow & Prompt Guide](./docs/ai-workflow.md)** — How to leverage `AGENTS.md` and `.agents/skills/` for fast, safe AI-assisted development.
- **[ADR-001: Project Setup & Stack](./docs/adr/001-project-setup-and-stack.md)**
- **[ADR-002: Multi-Tenancy & PostgreSQL RLS](./docs/adr/002-multi-tenancy-and-rls.md)**
- **[ADR-003: Standalone Multi-App IAM Service (Model 3 / IdAMAN)](./docs/adr/003-standalone-iam-service-model-3.md)**
- **[Senior Engineering Roadmap](./docs/senior-roadmap.md)**

## Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev:iam` | Run standalone IAM service (`apps/iam`, port `3001`) |
| `npm run dev:api` | Run Business API (`apps/api`, port `3000`, `APP_ID=app-tasks`) |
| `npm run dev:web` | Run React Admin Portal (`apps/web`, port `5173`) |
| `npm run check` | Run `typecheck`, `lint`, `test`, and `build` across all workspaces |
| `npm run typecheck` | Strict TypeScript type-check across all workspaces |
| `npm run lint` | Run ESLint across `packages/iam-client`, `apps/iam`, `apps/api`, `apps/web` |
| `npm run test` | Run Vitest suites across `apps/iam`, `apps/api`, `apps/web` |
| `npm run build` | Build `packages/iam-client`, `apps/iam`, `apps/api`, and `apps/web` |
| `npm run prisma:validate` | Validate both IAM and API Prisma schemas |

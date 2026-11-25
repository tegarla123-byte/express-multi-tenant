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

### 3. Run the API Server Locally
```bash
cp .env.example .env
npm run dev
```
The server starts on `http://localhost:3000`.

### 4. Try Multi-Tenant Requests Locally
In local `AUTH_MODE=header`, use the seeded demo identities (`user-alice`, `user-bob`, `user-auditor`, `user-charlie`) and organizations (`org-acme`, `org-globex`):

```bash
# 1. Health check
curl http://localhost:3000/health/live

# 2. List organizations available to Alice (OWNER in Acme, MEMBER in Globex)
curl -H "X-User-Id: user-alice" http://localhost:3000/api/v1/me/organizations

# 3. Create a task in Acme
curl -X POST http://localhost:3000/api/v1/tasks \
  -H "Content-Type: application/json" \
  -H "X-User-Id: user-alice" \
  -H "X-Org-Id: org-acme" \
  -d '{"title":"Prepare Q4 audit report","assigneeId":"user-bob"}'

# 4. List tasks in Globex (strictly isolated — Acme tasks will NEVER appear)
curl -H "X-User-Id: user-charlie" -H "X-Org-Id: org-globex" \
  http://localhost:3000/api/v1/tasks

# 5. View append-only audit logs for Acme (requires audit:read permission)
curl -H "X-User-Id: user-auditor" -H "X-Org-Id: org-acme" \
  http://localhost:3000/api/v1/audit-logs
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
│   ├── add-tenant-module/           # Scaffold new tenant-scoped vertical slices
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
└── apps/api/
    ├── prisma/schema.prisma         # Normalized multi-tenant PostgreSQL schema
    └── src/
        ├── app.ts                   # Express app factory (testable via Supertest)
        ├── server.ts                # HTTP server bootstrap + graceful shutdown
        ├── config/                  # Zod env validation + Pino structured logger
        ├── common/                  # AppError, RFC 7807, pagination, middlewares
        ├── tenancy/                 # AsyncLocalStorage context, RBAC, tenant middleware
        ├── infrastructure/          # Postgres RLS tx helper, append-only AuditService
        ├── modules/                 # Domain vertical slices (health, organizations, tasks, audit)
        ├── routes/v1.routes.ts      # Central /api/v1 route mounting
        └── tests/                   # Unit & Supertest tenant-isolation tests
```

---

## Documentation Index

- **[Architecture Guide](./docs/architecture.md)** — Defense-in-Depth multi-tenancy, request lifecycle, and strict layer boundaries.
- **[API Conventions](./docs/api-conventions.md)** — RFC 7807 errors, cursor pagination, optimistic locking, and Flutter backward compatibility.
- **[Testing Guide](./docs/testing-guide.md)** — How to write tenant isolation, RBAC, and concurrency tests.
- **[AI Workflow & Prompt Guide](./docs/ai-workflow.md)** — How to leverage `AGENTS.md` and `.agents/skills/` for fast, safe AI-assisted development.
- **[ADR-001: Project Setup & Stack](./docs/adr/001-project-setup-and-stack.md)**
- **[ADR-002: Multi-Tenancy & PostgreSQL RLS](./docs/adr/002-multi-tenancy-and-rls.md)**
- **[Senior Engineering Roadmap](./docs/senior-roadmap.md)**

## Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Run Express API with hot reload (`tsx watch`) |
| `npm run check` | Run `typecheck`, `lint`, `test`, and `build` |
| `npm run typecheck` | Strict TypeScript type-check (`noUncheckedIndexedAccess`) |
| `npm run lint` | Run ESLint across `apps/api/src` |
| `npm run test` | Run Vitest unit & integration test suite |
| `npm run build` | Compile TypeScript to `apps/api/dist` |
| `npm run prisma:validate` | Validate `apps/api/prisma/schema.prisma` |

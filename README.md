# Express Multi-Tenant SaaS Platform (Model 3 / IdAMAN Architecture)

A production-oriented **TypeScript monorepo** demonstrating **Model 3 (IdAMAN-style) multi-tenancy**: a standalone IAM service (`apps/iam`) managing Organizations, Registered Applications (`appId`), and 3D RBAC with **RS256 JWKS token exchange**, consumed by a decoupled Business API (`apps/api`) and a React Admin Portal (`apps/web`) — complete with OpenAPI 3.1 / Swagger UI, PostgreSQL RLS readiness, append-only audit logs, and **AI-ready rules & skills**.

```mermaid
flowchart LR
    Web["apps/web<br/>React Admin Portal (:5173)"]
    Other["External Apps / Flutter<br/>(Other Repos)"]
    IAM["apps/iam<br/>Standalone IAM (:3001)<br/>3D RBAC + RS256 JWKS"]
    API["apps/api<br/>Business API (:3000)<br/>APP_ID = app-tasks"]
    SDK["packages/iam-client<br/>Shared SDK & JWKS Verifier"]

    Web -->|"1. Token Exchange (orgId, appId)"| IAM
    Other -->|"1. Token Exchange"| IAM
    Web -->|"2. Bearer Scoped JWT + X-Org-Id"| API
    API -.->|"Cached /.well-known/jwks.json<br/>& FK checks"| IAM
    API --- SDK
    IAM --- SDK
```

---

## Table of Contents

1. [Quick Start (2 Minutes)](#1-quick-start-2-minutes)
2. [Local URLs & Services](#2-local-urls--services)
3. [Monorepo Workspaces & Folder Structure](#3-monorepo-workspaces--folder-structure)
4. [Demo Sandbox (Seeded Users, Orgs & App IDs)](#4-demo-sandbox-seeded-users-orgs--app-ids)
5. [Core Architecture & Security Guarantees](#5-core-architecture--security-guarantees)
6. [Documentation Hub (Categorized)](#6-documentation-hub-categorized)
7. [Developer Workflows & npm Scripts](#7-developer-workflows--npm-scripts)
8. [Local Infrastructure (Docker Compose)](#8-local-infrastructure-docker-compose)

---

## 1. Quick Start (2 Minutes)

**Prerequisites:** Node.js `>= 20`, npm `>= 10` (Docker is optional — all tests and local demo flows run out of the box).

```bash
# 1. Install all workspaces (root, packages/iam-client, apps/iam, apps/api, apps/web)
npm install

# 2. Verify everything works (typecheck + lint + 31 tests + builds)
npm run check

# 3. Copy environment template
cp .env.example .env
```

Start the 3 services in separate terminals:

```bash
npm run dev:iam   # Terminal 1 -> Standalone IAM service (port 3001)
npm run dev:api   # Terminal 2 -> Business API, APP_ID=app-tasks (port 3000)
npm run dev:web   # Terminal 3 -> React Admin Portal (port 5173)
```

Open **`http://localhost:5173`** to switch demo users/organizations and watch live token exchange, RBAC gating, optimistic locking, and audit logs in action.

---

## 2. Local URLs & Services

| Service | Base URL | Interactive Docs (Swagger UI) | Machine-Readable Spec / Keys |
| :--- | :--- | :--- | :--- |
| **React Admin Portal (`apps/web`)** | `http://localhost:5173` | — | Vite proxies `/iam` → `:3001`, `/api` → `:3000` |
| **IAM Service (`apps/iam`)** | `http://localhost:3001` | [`http://localhost:3001/docs`](http://localhost:3001/docs) | [`/openapi.json`](http://localhost:3001/openapi.json) · [`/.well-known/jwks.json`](http://localhost:3001/.well-known/jwks.json) |
| **Business API (`apps/api`)** | `http://localhost:3000` | [`http://localhost:3000/docs`](http://localhost:3000/docs) | [`/openapi.json`](http://localhost:3000/openapi.json) · [`/health/live`](http://localhost:3000/health/live) |

---

## 3. Monorepo Workspaces & Folder Structure

Orchestrated via npm Workspaces in [`package.json`](./package.json) (`apps/*` + `packages/*`):

| Workspace | Package Name | Type | Responsibility | Database Ownership |
| :--- | :--- | :--- | :--- | :--- |
| [`apps/iam/`](./apps/iam) | `@emt/iam` | Express Service (`:3001`) | Orgs, App IDs, Users, 3D Memberships, RS256 JWKS, Token Exchange | Own DB (`apps/iam/prisma/schema.prisma`) |
| [`apps/api/`](./apps/api) | `@emt/api` | Express Service (`:3000`) | Domain API (`APP_ID=app-tasks`): Tasks, Audit Logs, future Forms/Envelopes | Own DB (`apps/api/prisma/schema.prisma`, RLS) |
| [`apps/web/`](./apps/web) | `@emt/web` | React + Vite (`:5173`) | Admin Portal with Org Switcher, `<Can>` RBAC, TanStack Query, RHF + Zod | None (stateless SPA) |
| [`packages/iam-client/`](./packages/iam-client) | `@emt/iam-client` | Shared Library (SDK) | Typed IAM DTOs, cached `IamHttpClient`, offline RS256 JWKS verifier | None |

<details>
<summary><strong>Expand full repository tree</strong></summary>

```text
express-multi-tenant/
├── AGENTS.md                        # Always-on rules for AI coding agents
├── CLAUDE.md                        # Claude Code pointer to AGENTS.md & skills
├── package.json                     # Root workspace orchestrator & scripts
├── docker-compose.yml               # PostgreSQL 16, Redis 7, MinIO (S3), Mailpit (SMTP)
├── infra/postgres/init.sql          # Non-superuser app_user (NOBYPASSRLS) for RLS
├── .agents/skills/                  # Progressive-disclosure AI runbooks
│   ├── add-tenant-module/           # Scaffold a backend domain vertical slice
│   ├── add-web-feature/             # Scaffold a React feature slice
│   ├── multi-tenant-security-audit/ # Audit PRs for cross-tenant, appId & RBAC leaks
│   ├── prisma-rls-migration/        # Normalized snake_case schemas + Postgres RLS SQL
│   └── write-adr/                   # Write Architecture Decision Records
├── docs/                            # Guides, ADRs, requirements & roadmap
├── packages/
│   └── iam-client/src/              # Shared types, IamHttpClient, RS256 JWKS verifier
└── apps/
    ├── iam/
    │   ├── prisma/schema.prisma     # Organization, Application, User, UserAppMembership, IamAuditLog
    │   └── src/
    │       ├── crypto/              # RS256 keypair manager & JWT signer
    │       ├── directory/           # 3D (userId, orgId, appId) RBAC directory
    │       ├── docs/openapi.ts      # OpenAPI 3.1 spec served at /openapi.json & /docs
    │       ├── routes/              # /.well-known/jwks.json & /iam/v1/*
    │       └── tests/               # 3D access, JWKS verification, revocation tests
    ├── api/
    │   ├── prisma/schema.prisma     # Domain-only Task & AuditLog (zero cross-service SQL FKs)
    │   └── src/
    │       ├── app.ts / server.ts   # Testable Express factory + graceful shutdown
    │       ├── config/              # Fail-fast Zod env & Pino structured logger
    │       ├── common/              # AppError, RFC 7807, cursor pagination, middlewares
    │       ├── docs/openapi.ts      # OpenAPI 3.1 spec (auto-derived from Zod via z.toJSONSchema)
    │       ├── tenancy/             # AsyncLocalStorage, RemoteIamTenantDirectory, JWKS middleware
    │       ├── infrastructure/      # PostgreSQL RLS tx helper, append-only AuditService
    │       ├── modules/             # Vertical slices: health, organizations, tasks, audit
    │       ├── routes/v1.routes.ts  # Central /api/v1 router
    │       └── tests/               # Tenant isolation & Model 3 cross-service JWKS tests
    └── web/src/
        ├── app/                     # TenantProvider (token exchange + cache flush), ErrorBoundary, App
        ├── lib/                     # Typed fetch client (Bearer JWT + X-Org-Id) + RFC 7807 parser
        ├── components/              # OrgSwitcher, <Can> RBAC guard, ProblemBanner
        ├── features/                # Feature slices: tasks, audit
        └── tests/                   # React Testing Library cache isolation & RBAC tests
```

</details>

---

## 4. Demo Sandbox (Seeded Users, Orgs & App IDs)

In local development (`AUTH_MODE=header`), `apps/iam` comes pre-seeded to let you explore **multi-org** and **multi-app (3D)** access control immediately:

| User (`X-User-Id`) | Email | `org-acme` (`app-tasks`) | `org-globex` (`app-tasks`) | `org-acme` (`app-finance`) | `org-globex` (`app-finance`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `user-alice` | `alice@acme.test` | **OWNER** | **MEMBER** | **AUDITOR** | — |
| `user-bob` | `bob@acme.test` | **MEMBER** | — | — | — |
| `user-auditor` | `auditor@acme.test` | **AUDITOR** | — | — | — |
| `user-charlie` | `charlie@globex.test` | — | **ADMIN** | — | **ADMIN** |

### Quick End-to-End `curl` Walkthrough

```bash
# 1. Inspect registered applications (App IDs) in apps/iam
curl http://localhost:3001/iam/v1/applications

# 2. Exchange a short-lived RS256 Scoped JWT for Alice in (org-acme, app-tasks)
curl -X POST http://localhost:3001/iam/v1/tokens/exchange \
  -H "Content-Type: application/json" \
  -H "X-User-Id: user-alice" \
  -d '{"organizationId":"org-acme","appId":"app-tasks"}'

# 3. Inspect public RS256 keys used by apps/api (and any external repo) to verify JWTs offline
curl http://localhost:3001/.well-known/jwks.json

# 4. Call apps/api using the RS256 Bearer token from step 2
curl -X POST http://localhost:3000/api/v1/tasks \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <SCOPED_JWT>" \
  -H "X-Org-Id: org-acme" \
  -d '{"title":"Prepare Q4 audit report","assigneeId":"user-bob"}'
```

> **Try breaking isolation:** Exchange a token with `"appId": "app-finance"` and send it to `apps/api` (`APP_ID=app-tasks`) — `apps/api` rejects it with `401 Unauthorized` because `aud !== 'app-tasks'`.

---

## 5. Core Architecture & Security Guarantees

- **3D Multi-App Access Control (Model 3):** Permissions are scoped to `(userId, organizationId, appId)`. Backends verify RS256 Scoped JWTs **locally via cached JWKS** (~0.05 ms, no hot-path bottleneck to `apps/iam`).
- **Defense-in-Depth Tenant Isolation:**
  1. `AsyncLocalStorage` (`TenantContext`) bound after verifying the JWT/membership and checking `X-Org-Id === token.orgId`.
  2. Explicit `organizationId` parameter on every repository query + cross-tenant FK checks + `404 Not Found` (never `403`) on cross-tenant IDs.
  3. PostgreSQL Row-Level Security ready via `withTenantTransaction` (`set_config('app.current_tenant_id', $1, true)` — transaction-`LOCAL`) and least-privilege `app_user` (`NOBYPASSRLS`).
- **Client-Side Tenant Safety:** Switching organizations or users in `apps/web` calls `queryClient.clear()` immediately so Org A cache never flashes in Org B.
- **Data Integrity & Auditability:** Optimistic locking (`version` → `409 Conflict`), cursor-based pagination, append-only audit logs with automatic secret redaction, and uniform RFC 7807 `application/problem+json` errors.
- **Multi-Client Contract:** Versioned `/api/v1` and `/iam/v1` endpoints with OpenAPI 3.1 specs designed for both React Web and Flutter Mobile.

---

## 6. Documentation Hub (Categorized)

### System Design & Engineering Standards
| Document | What You'll Learn |
| :--- | :--- |
| [**Architecture Guide**](./docs/architecture.md) | Model 3 topology, 3-layer Defense in Depth, request lifecycle diagrams, and strict vertical-slice layer boundaries |
| [**API Conventions**](./docs/api-conventions.md) | REST `/api/v1` & `/iam/v1`, RFC 7807 Problem Details, cursor pagination, optimistic locking, and Flutter backward compatibility |
| [**Testing Guide**](./docs/testing-guide.md) | Mandatory 6-point tenant isolation & RBAC test checklist and reference test suites across IAM, API, and Web |

### Architecture Decision Records (ADRs)
| ADR | Decision Recorded |
| :--- | :--- |
| [**ADR-001: Project Setup & Stack**](./docs/adr/001-project-setup-and-stack.md) | npm workspaces, vertical-slice modular Express, strict TypeScript, Zod, Pino, and RFC 7807 |
| [**ADR-002: Multi-Tenancy & PostgreSQL RLS**](./docs/adr/002-multi-tenancy-and-rls.md) | Shared Schema + 3-layer Defense in Depth vs. Database-per-Tenant / Schema-per-Tenant |
| [**ADR-003: Standalone IAM Service (Model 3 / IdAMAN)**](./docs/adr/003-standalone-iam-service-model-3.md) | Extracting `apps/iam` + `packages/iam-client`, 3D RBAC, RS256 JWKS token exchange, and zero cross-service SQL FKs |

### AI-Assisted Development (Rules, Prompts & Skills)
| Resource | Purpose |
| :--- | :--- |
| [**`AGENTS.md`**](./AGENTS.md) / [**`CLAUDE.md`**](./CLAUDE.md) | Always-on engineering rules automatically loaded by AI coding agents |
| [**AI Workflow & Prompt Templates**](./docs/ai-workflow.md) | Ready-to-paste prompts for adding modules, wiring Prisma RLS, running security audits, and writing ADRs |
| [**Skill: `add-tenant-module`**](./.agents/skills/add-tenant-module/SKILL.md) | Step-by-step runbook + templates to scaffold a new tenant-scoped Express module & OpenAPI docs |
| [**Skill: `add-web-feature`**](./.agents/skills/add-web-feature/SKILL.md) | Step-by-step runbook to scaffold a new React feature with TanStack Query, RHF + Zod, and `<Can>` |
| [**Skill: `multi-tenant-security-audit`**](./.agents/skills/multi-tenant-security-audit/SKILL.md) | Security audit checklist for cross-tenant leaks, `appId` replay, RBAC gaps, RLS, and audit redaction |
| [**Skill: `prisma-rls-migration`**](./.agents/skills/prisma-rls-migration/SKILL.md) | `snake_case` schema rules, tenant-first composite indexes, and PostgreSQL RLS migration SQL |
| [**Skill: `write-adr`**](./.agents/skills/write-adr/SKILL.md) | Template & workflow for recording new architectural decisions in `docs/adr/` |

### Product Requirements & Learning Roadmap
| Document | Purpose |
| :--- | :--- |
| [**Product & Role Requirements**](./docs/requirement.md) | Target full-stack SaaS requirements (Tasks, Forms, Document Envelopes, Scheduling, AWS, React, Flutter) |
| [**Senior Full-Stack Roadmap**](./docs/senior-roadmap.md) | Step-by-step learning modules ([`00`](./docs/roadmap/00-persiapan-dan-mindset.md) → [`08`](./docs/roadmap/08-interview-dan-karir.md)) and progress tracker |

---

## 7. Developer Workflows & npm Scripts

### Running Services
| Command | Action |
| :--- | :--- |
| `npm run dev:iam` | Start `apps/iam` in watch mode (`http://localhost:3001`) |
| `npm run dev:api` | Start `apps/api` in watch mode (`http://localhost:3000`, `APP_ID=app-tasks`) |
| `npm run dev:web` | Start `apps/web` Vite dev server (`http://localhost:5173`) |

### Verification & Quality Gates
| Command | Action |
| :--- | :--- |
| `npm run check` | **Full gate:** `typecheck` + `lint` + `test` + `build` across all 4 workspaces |
| `npm run typecheck` | Strict TypeScript check (`strict: true`, `noUncheckedIndexedAccess: true`) |
| `npm run lint` / `npm run lint:fix` | ESLint across `packages/iam-client`, `apps/iam`, `apps/api`, `apps/web` |
| `npm run test` | Run all Vitest suites (`test:iam`, `test:api`, `test:web` to target one app) |
| `npm run build` | Build SDK (`tsc`), IAM (`tsc`), API (`tsc`), and Web (`vite build`) |
| `npm run prisma:validate` | Validate both `apps/iam/prisma/schema.prisma` and `apps/api/prisma/schema.prisma` |
| `npm audit` | Audit dependencies across the entire monorepo (`--omit=dev` for runtime-only) |

### Installing Packages Into a Specific Workspace
Always run from the repository root (keeps one unified `package-lock.json` and hoisted `node_modules/`):
```bash
npm install bullmq ioredis --workspace=apps/api
npm install lucide-react --workspace=apps/web
```

---

## 8. Local Infrastructure (Docker Compose)

When you are ready to connect real PostgreSQL + RLS, Redis/BullMQ, S3 presigned uploads (MinIO), and email capture (Mailpit):

```bash
docker compose up -d
```

| Container | Port(s) | Purpose |
| :--- | :--- | :--- |
| **PostgreSQL 16** | `5432` | Auto-provisions non-superuser `app_user` (`NOBYPASSRLS`) via [`infra/postgres/init.sql`](./infra/postgres/init.sql) |
| **Redis 7** | `6379` | BullMQ queues, rate limiting, and IAM cache |
| **MinIO (S3)** | `9000` (API) · `9001` (Console) | Local S3-compatible storage for Document Envelopes |
| **Mailpit** | `1025` (SMTP) · `8025` (Web UI) | Local email catcher for notifications & reminders |

# AI Workflow & Prompting Guide

This repository is engineered so AI coding assistants (Antigravity, Claude Code, Codex, Cursor, etc.) produce consistent, secure, multi-tenant code with minimal back-and-forth.

---

## How AI Context Works in This Repo

1. **Always-On Rules (`AGENTS.md` / `CLAUDE.md`)**
   - Automatically loaded into every AI session.
   - Enforces non-negotiable invariants: tenant isolation, layer boundaries (no Express in services), RBAC permissions, RFC 7807 errors, audit logging, and `npm run check`.

2. **On-Demand Skills (`.agents/skills/`)**
   - Loaded only when relevant (progressive disclosure keeps context clean):
     - `add-tenant-module` — Step-by-step runbook + templates to scaffold a new tenant-scoped Express module.
     - `add-web-feature` — Step-by-step runbook to scaffold a new React feature slice in `apps/web`.
     - `multi-tenant-security-audit` — Systematic security audit for PRs, endpoints, RBAC, and RLS.
     - `prisma-rls-migration` — Schema conventions, tenant-first composite indexes, and PostgreSQL RLS SQL.
     - `write-adr` — Concise Architecture Decision Record template.

3. **Canonical Reference Code (`apps/api/src/modules/tasks/`)**
   - Demonstrates every pattern working together: Zod validation, cursor pagination, optimistic locking, cross-tenant FK validation, RBAC, DTO mapping, and audit logging.

---

## Ready-to-Use Prompt Templates

### 1. Add a New Multi-Tenant Domain Module
> "Using the `add-tenant-module` skill, create a new `forms` module supporting `Form`, immutable `FormVersion` (`DRAFT` -> `PUBLISHED`), and `FormSubmission`. Enforce `forms:read`, `forms:write`, and `forms:publish` RBAC permissions, write audit logs on mutations, and add full tenant-isolation tests."

### 2. Wire PostgreSQL + Prisma + RLS
> "Using the `prisma-rls-migration` skill, implement `PrismaTaskRepository` backed by `apps/api/prisma/schema.prisma` (wrapping queries in `withTenantTransaction` + RLS SQL) and `PrismaIamDirectory` backed by `apps/iam/prisma/schema.prisma`, then update `/health/ready` in both services to probe PostgreSQL."

### 3. Security Audit Before Merging a PR
> "Run the `multi-tenant-security-audit` skill across `apps/iam/`, `apps/api/`, and `apps/web/`. Report any cross-tenant isolation gaps, cross-app `appId` token bypasses, RBAC oversights, or audit redaction issues with exact file paths and fixes."

### 4. Add Enterprise Auth (OIDC / Cognito JWKS) to `apps/iam`
> "Implement upstream OIDC/Cognito JWT verification in `apps/iam` for `AUTH_MODE=jwt` using `jose` JWKS (validating `iss`, `aud`, `exp`), add `POST /iam/v1/auth/discover` for per-org Home Realm Discovery, write integration tests for valid/expired/tampered tokens, and document the design with `write-adr`."

### 5. Document an Architectural Decision
> "Use the `write-adr` skill to create `docs/adr/004-enterprise-sso-and-oidc.md` explaining our OIDC PKCE + Cognito/Keycloak broker and Home Realm Discovery design."

---

## Tips for Fast, Reliable AI Sessions

- **Reference a skill by name** when you want a repeatable procedure followed verbatim.
- **Ask the agent to run `npm run check`** as its Definition of Done — it verifies types, ESLint, Vitest tests, and build in one command.
- **Keep tasks scoped to one vertical slice** (e.g., one module or one infrastructure upgrade per PR/session) so reviews and tests stay crisp.

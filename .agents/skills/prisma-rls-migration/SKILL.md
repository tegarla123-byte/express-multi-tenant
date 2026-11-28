---
name: prisma-rls-migration
description: >-
  Use this skill when adding or modifying tables in apps/api/prisma/schema.prisma,
  creating Prisma migrations, or adding PostgreSQL Row-Level Security (RLS) policies
  for multi-tenant tables.
---

# Prisma & PostgreSQL RLS Migration Runbook

This repository maintains **two separate Prisma schemas** (Model 3 service isolation):
- `apps/iam/prisma/schema.prisma` — IAM DB (`Organization`, `Application`, `User`, `UserAppMembership`, `IamAuditLog`).
- `apps/api/prisma/schema.prisma` — Domain-only DB (`Task`, `AuditLog`, plus future domain tables like `Form`, `Envelope`, `Schedule`).

Follow these exact rules when evolving either schema and its PostgreSQL migrations.

## Schema Design Rules

1. **Naming Convention**
   - Prisma fields and model names: `camelCase` / `PascalCase`.
   - PostgreSQL columns and tables: `snake_case` via `@map("...")` and `@@map("...")`.
   - Primary keys and foreign keys: `@db.Uuid` (except string `Application.id` such as `app-tasks`).
   - All timestamps: `@db.Timestamptz(6)` (stored in UTC).

2. **Multi-Tenant Columns & Composite Indexes (`apps/api/prisma/schema.prisma`)**
   - Every tenant-owned domain table MUST include a **plain UUID** `organizationId` column (**NO** SQL `@relation` to `Organization` or `User`, which live in `apps/iam`'s separate database):
     ```prisma
     organizationId String @map("organization_id") @db.Uuid
     ```
   - **Always put `organizationId` FIRST** in composite indexes and unique constraints:
     - `@@index([organizationId, createdAt, id])` (supports cursor pagination)
     - `@@unique([organizationId, slug])` (slugs unique per tenant, not globally)

3. **PostgreSQL Row-Level Security (RLS) Migration SQL**
   After generating a migration with `--create-only`, append RLS SQL for every new tenant-owned table `<table_name>`:

   ```sql
   ALTER TABLE "<table_name>" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "<table_name>" FORCE ROW LEVEL SECURITY;

   CREATE POLICY "<table_name>_tenant_isolation"
     ON "<table_name>"
     USING (
       organization_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
     )
     WITH CHECK (
       organization_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
     );
   ```

4. **Append-Only Protection for `audit_logs`**
   Ensure `app_user` only has `SELECT, INSERT` on `audit_logs` (revoke `UPDATE, DELETE` in migration SQL):
   ```sql
   REVOKE UPDATE, DELETE ON TABLE "audit_logs" FROM app_user;
   ```

5. **Zero-Downtime Migrations (Expand & Contract)**
   - Never `DROP COLUMN` or `RENAME COLUMN` in a single release when serving live Web + Flutter clients.
   - Release 1 (Expand): add nullable new column, dual-write, backfill.
   - Release 2 (Switch): switch reads to new column.
   - Release 3 (Contract): drop old column after old clients/deploys drain.
   - Use `prisma migrate dev` locally and `prisma migrate deploy` in CI/production (never `prisma db push` in production).

## Validation

```bash
npm run prisma:validate
```

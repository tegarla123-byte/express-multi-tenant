# CLAUDE.md

Follow all project rules, architecture invariants, commands, and skill references defined in [`AGENTS.md`](./AGENTS.md).

Available workspace skills live in [`.agents/skills/`](./.agents/skills/):
- `add-tenant-module` — Scaffold a new tenant-scoped Express module end to end.
- `add-web-feature` — Scaffold a new multi-tenant React feature in `apps/web`.
- `multi-tenant-security-audit` — Audit endpoints and queries for tenant isolation and RBAC safety.
- `prisma-rls-migration` — Evolve Prisma schema with PostgreSQL RLS policies.
- `write-adr` — Document architecture decisions in `docs/adr/`.

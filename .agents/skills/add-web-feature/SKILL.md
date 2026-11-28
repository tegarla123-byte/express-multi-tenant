---
name: add-web-feature
description: >-
  Use this skill when adding a new feature page or module (such as forms,
  document envelopes, or schedules) to apps/web/src/features/. Ensures TanStack Query
  tenant-scoped caching, React Hook Form + Zod validation, RBAC <Can> guards,
  RFC 7807 ProblemBanner error display, and React Testing Library tests.
---

# Add a Multi-Tenant React Feature (`apps/web`)

Follow this procedure whenever you add a new UI feature under `apps/web/src/features/<feature>/`.
Refer to `apps/web/src/features/tasks/` as the canonical reference implementation.

## Steps

1. **Create the Feature Folder (`apps/web/src/features/<feature>/`)**
   - `<name>.schemas.ts` — Zod form validation schemas + TypeScript DTO interfaces matching `apps/api/src/modules/<domain>/<name>.schema.ts`.
   - `<name>.api.ts` — TanStack Query hooks (`useQuery` / `useInfiniteQuery` / `useMutation`):
     - Always pull `{ userId, activeOrgId, accessToken }` from `useTenant()` and call `apiRequest(...)` from `apps/web/src/lib/api-client.ts` with `{ auth: { userId, orgId: activeOrgId, accessToken } }`.
     - **Always include `activeOrgId` in every `queryKey`** (e.g., `['forms', activeOrgId, 'list']`).
     - Gate queries with `enabled: Boolean(activeOrgId && accessToken)` (and `hasPermission(...)` when restricted).
     - Invalidate relevant feature keys and `['audit-logs', activeOrgId]` on mutations.
   - `<Name>Page.tsx` — Feature UI component:
     - Use React Hook Form + `zodResolver` for forms.
     - Use `<Can permission="...">` from `apps/web/src/components/Can.tsx` to hide unauthorized controls (remember: `<Can>` is UX only; the Express backend enforces real RBAC).
     - Display API errors (including `409 Conflict` optimistic locking errors) via `<ProblemBanner error={...} />`.
     - Handle loading, empty, and error states cleanly — never fetch in raw `useEffect`.

2. **Wire Navigation in `apps/web/src/app/App.tsx`**
   - Register the new tab/route inside `PortalShell` so switching tenants via `<OrgSwitcher />` automatically flushes `queryClient.clear()` and reloads the feature cleanly for the new organization.

3. **Write Frontend Tests (`apps/web/src/tests/`)**
   - Verify RBAC visibility with `<TenantProvider valueOverride={...}>`.
   - Verify form validation or conflict handling where applicable.

## Validation

Run from the repository root:

```bash
npm run check
```

Confirm typecheck, ESLint (`no-console`, React hooks rules), Vitest tests (both `apps/api` and `apps/web`), and builds pass with 0 errors.

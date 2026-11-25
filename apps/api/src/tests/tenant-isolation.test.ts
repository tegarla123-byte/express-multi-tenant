import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import {
  InMemoryAuditRepository,
  redactSensitiveFields,
} from '../infrastructure/audit/audit.service.js';
import {
  withTenantTransaction,
  type RlsDatabaseClient,
} from '../infrastructure/database/tenant-transaction.js';
import { InMemoryTaskRepository } from '../modules/tasks/task.repository.js';
import { InMemoryTenantDirectory } from '../tenancy/tenant-store.js';

describe('Multi-Tenant Isolation, RBAC, Concurrency & Audit', () => {
  let tenantDirectory: InMemoryTenantDirectory;
  let taskRepository: InMemoryTaskRepository;
  let auditRepository: InMemoryAuditRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    tenantDirectory = new InMemoryTenantDirectory();
    taskRepository = new InMemoryTaskRepository();
    auditRepository = new InMemoryAuditRepository();
    app = createApp({
      tenantDirectory,
      taskRepository,
      auditRepository,
    });
  });

  describe('Authentication & Tenant Membership Boundaries', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/tasks').set('X-Org-Id', 'org-acme');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('rejects tenant-scoped requests missing X-Org-Id with 400', async () => {
      const res = await request(app).get('/api/v1/tasks').set('X-User-Id', 'user-alice');
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });

    it('rejects users attempting to access an organization they do not belong to with 403', async () => {
      // Bob is only a member of org-acme, NOT org-globex
      const res = await request(app)
        .get('/api/v1/tasks')
        .set('X-User-Id', 'user-bob')
        .set('X-Org-Id', 'org-globex');

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('lists only the authenticated user organizations for org switching', async () => {
      const res = await request(app)
        .get('/api/v1/me/organizations')
        .set('X-User-Id', 'user-alice');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ organizationId: 'org-acme', role: 'OWNER' }),
          expect.objectContaining({ organizationId: 'org-globex', role: 'MEMBER' }),
        ]),
      );
    });
  });

  describe('Cross-Tenant Data Isolation', () => {
    it('never leaks Org A tasks into Org B list, and returns 404 on cross-tenant GET/PATCH/DELETE', async () => {
      // Create task in Org A (Acme)
      const createRes = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Acme Confidential Roadmap' });

      expect(createRes.status).toBe(201);
      const acmeTaskId: string = createRes.body.data.id;

      // Org B (Globex) list must NOT include Acme's task
      const globexList = await request(app)
        .get('/api/v1/tasks')
        .set('X-User-Id', 'user-charlie')
        .set('X-Org-Id', 'org-globex');

      expect(globexList.status).toBe(200);
      expect(globexList.body.data).toHaveLength(0);

      // Org B GET by Acme task ID must return 404 (not 403, avoiding enumeration)
      const globexGet = await request(app)
        .get(`/api/v1/tasks/${acmeTaskId}`)
        .set('X-User-Id', 'user-charlie')
        .set('X-Org-Id', 'org-globex');
      expect(globexGet.status).toBe(404);

      // Org B PATCH on Acme task ID must fail with 404
      const globexPatch = await request(app)
        .patch(`/api/v1/tasks/${acmeTaskId}`)
        .set('X-User-Id', 'user-charlie')
        .set('X-Org-Id', 'org-globex')
        .send({ version: 1, title: 'Hijacked' });
      expect(globexPatch.status).toBe(404);

      // Org B DELETE on Acme task ID must fail with 404
      const globexDelete = await request(app)
        .delete(`/api/v1/tasks/${acmeTaskId}`)
        .set('X-User-Id', 'user-charlie')
        .set('X-Org-Id', 'org-globex');
      expect(globexDelete.status).toBe(404);

      // Verify Acme task remains completely intact
      const acmeGet = await request(app)
        .get(`/api/v1/tasks/${acmeTaskId}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme');
      expect(acmeGet.status).toBe(200);
      expect(acmeGet.body.data.title).toBe('Acme Confidential Roadmap');
    });

    it('rejects assigning a task to a user from another organization (cross-tenant FK guard)', async () => {
      // Charlie belongs only to org-globex; assigning him in org-acme must fail with 400
      const res = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Cross-tenant assignee test', assigneeId: 'user-charlie' });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('BAD_REQUEST');
    });
  });

  describe('Permission-Based RBAC & Multi-Org Role Switching', () => {
    it('blocks AUDITOR from creating tasks while allowing read + audit access', async () => {
      const writeRes = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-auditor')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Should fail' });
      expect(writeRes.status).toBe(403);

      const readRes = await request(app)
        .get('/api/v1/tasks')
        .set('X-User-Id', 'user-auditor')
        .set('X-Org-Id', 'org-acme');
      expect(readRes.status).toBe(200);

      const auditRes = await request(app)
        .get('/api/v1/audit-logs')
        .set('X-User-Id', 'user-auditor')
        .set('X-Org-Id', 'org-acme');
      expect(auditRes.status).toBe(200);
    });

    it('blocks MEMBER from deleting tasks and reading audit logs, including when OWNER switches orgs', async () => {
      // Bob (MEMBER in Acme) can create a task
      const created = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-bob')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Member task' });
      expect(created.status).toBe(201);

      // Bob cannot delete it or read audit logs
      const deleteByMember = await request(app)
        .delete(`/api/v1/tasks/${created.body.data.id}`)
        .set('X-User-Id', 'user-bob')
        .set('X-Org-Id', 'org-acme');
      expect(deleteByMember.status).toBe(403);

      const auditByMember = await request(app)
        .get('/api/v1/audit-logs')
        .set('X-User-Id', 'user-bob')
        .set('X-Org-Id', 'org-acme');
      expect(auditByMember.status).toBe(403);

      // Alice is OWNER in Acme (can delete), but MEMBER in Globex (cannot read Globex audit logs)
      const aliceDeleteAcme = await request(app)
        .delete(`/api/v1/tasks/${created.body.data.id}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme');
      expect(aliceDeleteAcme.status).toBe(204);

      const aliceAuditGlobex = await request(app)
        .get('/api/v1/audit-logs')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-globex');
      expect(aliceAuditGlobex.status).toBe(403);
    });
  });

  describe('Validation, Optimistic Locking & Cursor Pagination', () => {
    it('returns RFC 7807 validation errors with field details on invalid payloads', async () => {
      const res = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ title: '' });

      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'title' })]),
      );
    });

    it('rejects concurrent updates with stale version using 409 Conflict', async () => {
      const created = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Initial title' });
      const taskId: string = created.body.data.id;

      const firstUpdate = await request(app)
        .patch(`/api/v1/tasks/${taskId}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ version: 1, title: 'Updated v2' });
      expect(firstUpdate.status).toBe(200);
      expect(firstUpdate.body.data.version).toBe(2);

      // Stale client still sends version: 1 -> must fail with 409 Conflict
      const staleUpdate = await request(app)
        .patch(`/api/v1/tasks/${taskId}`)
        .set('X-User-Id', 'user-bob')
        .set('X-Org-Id', 'org-acme')
        .send({ version: 1, title: 'Stale overwrite attempt' });
      expect(staleUpdate.status).toBe(409);
      expect(staleUpdate.body.code).toBe('CONFLICT');
    });

    it('paginates tasks reliably using opaque cursors', async () => {
      for (const title of ['Task 1', 'Task 2', 'Task 3']) {
        await request(app)
          .post('/api/v1/tasks')
          .set('X-User-Id', 'user-alice')
          .set('X-Org-Id', 'org-acme')
          .send({ title });
      }

      const page1 = await request(app)
        .get('/api/v1/tasks?limit=2')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme');
      expect(page1.status).toBe(200);
      expect(page1.body.data).toHaveLength(2);
      expect(page1.body.meta.hasMore).toBe(true);
      expect(page1.body.meta.nextCursor).toBeTruthy();

      const page2 = await request(app)
        .get(`/api/v1/tasks?limit=2&cursor=${page1.body.meta.nextCursor}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme');
      expect(page2.status).toBe(200);
      expect(page2.body.data).toHaveLength(1);
      expect(page2.body.meta.hasMore).toBe(false);
      expect(page2.body.meta.nextCursor).toBeNull();

      const combinedIds = [
        ...page1.body.data.map((t: { id: string }) => t.id),
        ...page2.body.data.map((t: { id: string }) => t.id),
      ];
      expect(new Set(combinedIds).size).toBe(3);
    });
  });

  describe('Audit Trail & PostgreSQL RLS Helper', () => {
    it('records tenant-isolated before/after audit entries on create, update, and delete', async () => {
      const created = await request(app)
        .post('/api/v1/tasks')
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ title: 'Audit tracked task' });
      const taskId: string = created.body.data.id;

      await request(app)
        .patch(`/api/v1/tasks/${taskId}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme')
        .send({ version: 1, status: 'DONE' });

      await request(app)
        .delete(`/api/v1/tasks/${taskId}`)
        .set('X-User-Id', 'user-alice')
        .set('X-Org-Id', 'org-acme');

      const acmeLogs = await request(app)
        .get('/api/v1/audit-logs')
        .set('X-User-Id', 'user-auditor')
        .set('X-Org-Id', 'org-acme');

      expect(acmeLogs.status).toBe(200);
      expect(acmeLogs.body.data.map((l: { action: string }) => l.action)).toEqual([
        'task.deleted',
        'task.updated',
        'task.created',
      ]);

      const updateLog = acmeLogs.body.data[1];
      expect(updateLog.beforeState.status).toBe('TODO');
      expect(updateLog.afterState.status).toBe('DONE');
      expect(updateLog.actorId).toBe('user-alice');

      // Globex audit logs must not contain any Acme events
      const globexLogs = await request(app)
        .get('/api/v1/audit-logs')
        .set('X-User-Id', 'user-charlie')
        .set('X-Org-Id', 'org-globex');
      expect(globexLogs.status).toBe(200);
      expect(globexLogs.body.data).toHaveLength(0);
    });

    it('recursively redacts sensitive keys before persisting audit snapshots', () => {
      const sanitized = redactSensitiveFields({
        email: 'alice@acme.test',
        passwordHash: 'bcrypt-secret',
        nested: {
          accessToken: 'jwt-123',
          apiKey: 'sk-live-999',
          safeField: 'visible',
        },
      });

      expect(sanitized).toEqual({
        email: 'alice@acme.test',
        passwordHash: '[REDACTED]',
        nested: {
          accessToken: '[REDACTED]',
          apiKey: '[REDACTED]',
          safeField: 'visible',
        },
      });
    });

    it('configures transaction-LOCAL app.current_tenant_id inside withTenantTransaction', async () => {
      const executeRaw = vi.fn().mockResolvedValue(1);
      const fakeDb: RlsDatabaseClient = {
        $transaction: async (fn) => fn({ $executeRaw: executeRaw }),
      };

      const result = await withTenantTransaction(
        fakeDb,
        async (_tx, tenantId) => `scoped:${tenantId}`,
        'org-acme',
      );

      expect(result).toBe('scoped:org-acme');
      expect(executeRaw).toHaveBeenCalledTimes(1);
      const [templateStrings, tenantArg] = executeRaw.mock.calls[0] as [
        TemplateStringsArray,
        string,
      ];
      expect(templateStrings.join('')).toContain("set_config('app.current_tenant_id'");
      expect(templateStrings.join('')).toContain(', true)');
      expect(tenantArg).toBe('org-acme');
    });
  });
});

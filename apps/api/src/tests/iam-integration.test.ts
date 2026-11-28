import { createIamTokenVerifier } from '@emt/iam-client';
import express from 'express';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { RemoteIamTenantDirectory } from '../tenancy/remote-iam-directory.js';

/**
 * Contract test verifying `apps/api` (`APP_ID = app-tasks`) interacting with a remote
 * IdAMAN-style IAM HTTP server over real HTTP + RS256 JWKS verification, without importing
 * any internal source files from `apps/iam` (preserving full repo-split independence).
 */
describe('Model 3 Cross-Service Contract (apps/api <-> remote IAM via HTTP + RS256 JWKS)', () => {
  let iamServer: Server;
  let iamBaseUrl: string;
  let apiApp: ReturnType<typeof createApp>;
  let signToken: (claims: {
    sub: string;
    email: string;
    orgId: string;
    appId: string;
    role: string;
    permissions: string[];
  }) => Promise<string>;

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const publicJwk = await exportJWK(publicKey);
    publicJwk.kid = 'test-iam-key-1';
    publicJwk.alg = 'RS256';
    publicJwk.use = 'sig';

    signToken = async (claims) =>
      new SignJWT({
        email: claims.email,
        orgId: claims.orgId,
        appId: claims.appId,
        role: claims.role,
        permissions: claims.permissions,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-iam-key-1', typ: 'JWT' })
        .setSubject(claims.sub)
        .setIssuer('https://iam.local')
        .setAudience(claims.appId)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey);

    const fakeIam = express();
    fakeIam.get('/.well-known/jwks.json', (_req, res) => {
      res.json({ keys: [publicJwk] });
    });

    fakeIam.get('/iam/v1/access/check', (req, res) => {
      const userId = String(req.query.userId ?? '');
      const organizationId = String(req.query.organizationId ?? '');
      const appId = String(req.query.appId ?? '');

      const allowed =
        appId === 'app-tasks' &&
        organizationId === 'org-acme' &&
        (userId === 'user-alice' || userId === 'user-bob');

      res.json({
        data: {
          allowed,
          user: allowed ? { id: userId, email: `${userId}@acme.test`, name: userId } : null,
          organization: allowed
            ? {
                id: 'org-acme',
                name: 'Acme Corporation',
                slug: 'acme',
                ssoMode: 'SSO_OPTIONAL',
                createdAt: '2026-01-01T00:00:00.000Z',
              }
            : null,
          membership: allowed
            ? {
                id: `mem-${userId}`,
                userId,
                organizationId,
                appId,
                role: userId === 'user-alice' ? 'OWNER' : 'MEMBER',
                permissions:
                  userId === 'user-alice'
                    ? ['org:read', 'tasks:read', 'tasks:write', 'tasks:delete', 'audit:read']
                    : ['org:read', 'tasks:read', 'tasks:write'],
                status: 'ACTIVE',
              }
            : null,
        },
        meta: { requestId: 'iam-req-1' },
      });
    });

    iamServer = fakeIam.listen(0);
    await new Promise<void>((resolve) => iamServer.once('listening', resolve));
    const address = iamServer.address() as AddressInfo;
    iamBaseUrl = `http://127.0.0.1:${address.port}`;

    apiApp = createApp({
      tenantDirectory: new RemoteIamTenantDirectory({
        iamBaseUrl,
        appId: 'app-tasks',
        cacheTtlMs: 0,
      }),
      tokenVerifier: createIamTokenVerifier({
        iamBaseUrl,
        issuer: 'https://iam.local',
        expectedAppId: 'app-tasks',
      }),
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      iamServer.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('verifies RS256 Scoped JWT locally via JWKS and validates cross-tenant assignee against remote IAM', async () => {
    const tasksToken = await signToken({
      sub: 'user-alice',
      email: 'alice@acme.test',
      orgId: 'org-acme',
      appId: 'app-tasks',
      role: 'OWNER',
      permissions: ['org:read', 'tasks:read', 'tasks:write', 'tasks:delete', 'audit:read'],
    });

    // Valid assignee (user-bob is active in org-acme for app-tasks)
    const createRes = await request(apiApp)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${tasksToken}`)
      .set('X-Org-Id', 'org-acme')
      .send({ title: 'Model 3 JWKS Verified Task', assigneeId: 'user-bob' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.organizationId).toBe('org-acme');
    expect(createRes.body.data.assigneeId).toBe('user-bob');

    // Cross-tenant assignee (user-charlie belongs to org-globex -> remote IAM returns allowed: false)
    const badAssignee = await request(apiApp)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${tasksToken}`)
      .set('X-Org-Id', 'org-acme')
      .send({ title: 'Cross-tenant assignee rejected', assigneeId: 'user-charlie' });

    expect(badAssignee.status).toBe(400);
    expect(badAssignee.body.code).toBe('BAD_REQUEST');
  });

  it('rejects a valid RS256 JWT issued for another appId (app-finance) when sent to app-tasks', async () => {
    const financeToken = await signToken({
      sub: 'user-alice',
      email: 'alice@acme.test',
      orgId: 'org-acme',
      appId: 'app-finance',
      role: 'AUDITOR',
      permissions: ['org:read', 'invoices:read', 'audit:read'],
    });

    const replayRes = await request(apiApp)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${financeToken}`)
      .set('X-Org-Id', 'org-acme');

    expect(replayRes.status).toBe(401);
    expect(replayRes.body.code).toBe('UNAUTHORIZED');
  });

  it('rejects requests where X-Org-Id does not match the orgId signed inside the IAM JWT', async () => {
    const tasksToken = await signToken({
      sub: 'user-alice',
      email: 'alice@acme.test',
      orgId: 'org-acme',
      appId: 'app-tasks',
      role: 'OWNER',
      permissions: ['tasks:read'],
    });

    const mismatchRes = await request(apiApp)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${tasksToken}`)
      .set('X-Org-Id', 'org-globex');

    expect(mismatchRes.status).toBe(403);
    expect(mismatchRes.body.code).toBe('FORBIDDEN');
  });
});

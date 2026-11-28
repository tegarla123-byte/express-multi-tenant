import { createLocalJWKSet, jwtVerify } from 'jose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIamApp } from '../app.js';
import { InMemoryIamDirectory } from '../directory/iam-directory.js';

describe('Standalone IAM Service (Model 3 / IdAMAN 3D Access Control)', () => {
  let directory: InMemoryIamDirectory;
  let app: ReturnType<typeof createIamApp>;

  beforeEach(() => {
    directory = new InMemoryIamDirectory();
    app = createIamApp({ directory });
  });

  it('lists registered consuming applications (app IDs)', async () => {
    const res = await request(app).get('/iam/v1/applications');
    expect(res.status).toBe(200);
    expect(res.body.data.map((a: { id: string }) => a.id)).toEqual(
      expect.arrayContaining(['app-tasks', 'app-finance']),
    );
  });

  it('scopes user organizations and roles per appId (3D: user + org + appId)', async () => {
    // Alice has 2 orgs in app-tasks (Acme OWNER, Globex MEMBER)
    const tasksOrgs = await request(app)
      .get('/iam/v1/me/organizations?appId=app-tasks')
      .set('X-User-Id', 'user-alice');
    expect(tasksOrgs.status).toBe(200);
    expect(tasksOrgs.body.data).toHaveLength(2);
    expect(tasksOrgs.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ organizationId: 'org-acme', appId: 'app-tasks', role: 'OWNER' }),
        expect.objectContaining({ organizationId: 'org-globex', appId: 'app-tasks', role: 'MEMBER' }),
      ]),
    );

    // Same user Alice only has 1 org in app-finance (Acme AUDITOR)
    const financeOrgs = await request(app)
      .get('/iam/v1/me/organizations?appId=app-finance')
      .set('X-User-Id', 'user-alice');
    expect(financeOrgs.status).toBe(200);
    expect(financeOrgs.body.data).toHaveLength(1);
    expect(financeOrgs.body.data[0]).toMatchObject({
      organizationId: 'org-acme',
      appId: 'app-finance',
      role: 'AUDITOR',
    });
  });

  it('issues RS256 Scoped JWT verifiable via /.well-known/jwks.json and rejects wrong audience', async () => {
    const exchange = await request(app)
      .post('/iam/v1/tokens/exchange')
      .set('X-User-Id', 'user-alice')
      .send({ organizationId: 'org-acme', appId: 'app-finance' });

    expect(exchange.status).toBe(200);
    const token: string = exchange.body.data.accessToken;
    expect(exchange.body.data.membership.role).toBe('AUDITOR');

    const jwksRes = await request(app).get('/.well-known/jwks.json');
    expect(jwksRes.status).toBe(200);
    expect(jwksRes.body.keys).toHaveLength(1);

    const localJwks = createLocalJWKSet(jwksRes.body);

    // Valid for app-finance
    const verified = await jwtVerify(token, localJwks, {
      issuer: 'https://iam.local',
      audience: 'app-finance',
    });
    expect(verified.payload.sub).toBe('user-alice');
    expect(verified.payload.orgId).toBe('org-acme');
    expect(verified.payload.appId).toBe('app-finance');
    expect(verified.payload.role).toBe('AUDITOR');

    // MUST fail if replayed against app-tasks
    await expect(
      jwtVerify(token, localJwks, {
        issuer: 'https://iam.local',
        audience: 'app-tasks',
      }),
    ).rejects.toThrow();
  });

  it('blocks token exchange when user lacks access to that (org, appId) or after revocation', async () => {
    // Bob is in org-acme for app-tasks, NOT app-finance
    const wrongApp = await request(app)
      .post('/iam/v1/tokens/exchange')
      .set('X-User-Id', 'user-bob')
      .send({ organizationId: 'org-acme', appId: 'app-finance' });
    expect(wrongApp.status).toBe(403);

    // Bob succeeds for app-tasks before revocation
    const okBefore = await request(app)
      .post('/iam/v1/tokens/exchange')
      .set('X-User-Id', 'user-bob')
      .send({ organizationId: 'org-acme', appId: 'app-tasks' });
    expect(okBefore.status).toBe(200);

    // Revoke Bob's membership -> immediate 403
    await directory.revokeMembership('user-bob', 'org-acme', 'app-tasks');
    const afterRevoke = await request(app)
      .post('/iam/v1/tokens/exchange')
      .set('X-User-Id', 'user-bob')
      .send({ organizationId: 'org-acme', appId: 'app-tasks' });
    expect(afterRevoke.status).toBe(403);
  });

  it('serves OpenAPI 3.1 JSON at /openapi.json and Swagger UI at /docs/', async () => {
    const specRes = await request(app).get('/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.1.0');
    expect(specRes.body.paths).toHaveProperty('/iam/v1/tokens/exchange');
    expect(specRes.body.paths).toHaveProperty('/.well-known/jwks.json');

    const docsRes = await request(app).get('/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('Swagger UI');
  });
});

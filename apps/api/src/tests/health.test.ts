import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

describe('Health, Observability & Environment Config', () => {
  it('returns 200 on /health/live and propagates X-Request-Id', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/health/live')
      .set('X-Request-Id', 'req-trace-123');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe('req-trace-123');
    expect(res.body.data.status).toBe('ok');
    expect(res.body.meta.requestId).toBe('req-trace-123');
  });

  it('returns 200 on /health/ready when all probes succeed', async () => {
    const app = createApp({
      readinessProbes: [async () => ({ name: 'postgres', ok: true })],
    });
    const res = await request(app).get('/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks).toEqual([{ name: 'postgres', ok: true }]);
  });

  it('returns 503 RFC 7807 Problem Details on /health/ready when a probe fails', async () => {
    const app = createApp({
      readinessProbes: [async () => ({ name: 'postgres', ok: false, detail: 'Connection refused' })],
    });
    const res = await request(app).get('/health/ready');

    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.code).toBe('SERVICE_UNAVAILABLE');
    expect(res.body.requestId).toBeTruthy();
  });

  it('returns 404 RFC 7807 Problem Details for unknown routes', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.code).toBe('NOT_FOUND');
    expect(res.body.status).toBe(404);
  });

  it('forbids AUTH_MODE=header in production environment', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        AUTH_MODE: 'header',
      }),
    ).toThrow(/AUTH_MODE="header" is forbidden in production/);
  });

  it('serves OpenAPI 3.1 JSON at /openapi.json and Swagger UI at /docs/', async () => {
    const app = createApp();

    const specRes = await request(app).get('/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.1.0');
    expect(specRes.body.paths).toHaveProperty('/api/v1/tasks');
    expect(specRes.body.components.schemas).toHaveProperty('CreateTaskRequest');

    const docsRes = await request(app).get('/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('Swagger UI');
  });
});

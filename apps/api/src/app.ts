import { createIamTokenVerifier, type IamTokenVerifier } from '@emt/iam-client';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { errorHandlerMiddleware } from './common/middleware/error-handler.js';
import { httpLoggerMiddleware } from './common/middleware/http-logger.js';
import { notFoundMiddleware } from './common/middleware/not-found.js';
import { requestIdMiddleware } from './common/middleware/request-id.js';
import { env } from './config/env.js';
import { buildApiOpenApiSpec } from './docs/openapi.js';
import {
  AuditService,
  InMemoryAuditRepository,
  type AuditRepository,
} from './infrastructure/audit/audit.service.js';
import type { ReadinessProbe } from './modules/health/health.controller.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import {
  InMemoryTaskRepository,
  type TaskRepository,
} from './modules/tasks/task.repository.js';
import { createV1Router } from './routes/v1.routes.js';
import { RemoteIamTenantDirectory } from './tenancy/remote-iam-directory.js';
import {
  InMemoryTenantDirectory,
  type TenantDirectory,
} from './tenancy/tenant-store.js';

export interface AppDependencies {
  tenantDirectory?: TenantDirectory;
  tokenVerifier?: IamTokenVerifier;
  taskRepository?: TaskRepository;
  auditRepository?: AuditRepository;
  readinessProbes?: ReadinessProbe[];
}

/**
 * Constructs a configured Express application without binding a network port.
 * In `IAM_MODE=remote` (default for dev/prod), automatically delegates membership checks
 * and RS256 JWKS verification to the standalone `apps/iam` service for `env.APP_ID`.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  const useRemoteIam = env.resolvedIamMode === 'remote';

  const tenantDirectory =
    deps.tenantDirectory ??
    (useRemoteIam
      ? new RemoteIamTenantDirectory({
          iamBaseUrl: env.IAM_BASE_URL,
          appId: env.APP_ID,
          serviceKey: env.IAM_SERVICE_KEY,
        })
      : new InMemoryTenantDirectory());

  const tokenVerifier =
    deps.tokenVerifier ??
    (useRemoteIam
      ? createIamTokenVerifier({
          iamBaseUrl: env.IAM_BASE_URL,
          issuer: env.IAM_ISSUER,
          expectedAppId: env.APP_ID,
        })
      : undefined);

  const taskRepository = deps.taskRepository ?? new InMemoryTaskRepository();
  const auditRepository = deps.auditRepository ?? new InMemoryAuditRepository();
  const auditService = new AuditService(auditRepository);

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      // Swagger UI initializes inline scripts/styles on `/docs`
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(httpLoggerMiddleware);

  // Unauthenticated infrastructure & OpenAPI endpoints
  app.use('/health', createHealthRouter(deps.readinessProbes));
  const openApiSpec = buildApiOpenApiSpec();
  app.get('/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Versioned API surface (kept backward-compatible for React Web & Flutter Mobile)
  app.use(
    '/api/v1',
    createV1Router({
      tenantDirectory,
      tokenVerifier,
      taskRepository,
      auditService,
    }),
  );

  // Uniform RFC 7807 fallbacks
  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}

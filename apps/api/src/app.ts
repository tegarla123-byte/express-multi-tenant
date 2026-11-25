import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { errorHandlerMiddleware } from './common/middleware/error-handler.js';
import { httpLoggerMiddleware } from './common/middleware/http-logger.js';
import { notFoundMiddleware } from './common/middleware/not-found.js';
import { requestIdMiddleware } from './common/middleware/request-id.js';
import { env } from './config/env.js';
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
import {
  InMemoryTenantDirectory,
  type TenantDirectory,
} from './tenancy/tenant-store.js';

export interface AppDependencies {
  tenantDirectory?: TenantDirectory;
  taskRepository?: TaskRepository;
  auditRepository?: AuditRepository;
  readinessProbes?: ReadinessProbe[];
}

/**
 * Constructs a configured Express application without binding a network port.
 * Keeping `app.ts` separate from `server.ts` allows Supertest integration tests
 * to exercise the full middleware stack in-process with injected repositories.
 */
export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  const tenantDirectory = deps.tenantDirectory ?? new InMemoryTenantDirectory();
  const taskRepository = deps.taskRepository ?? new InMemoryTaskRepository();
  const auditRepository = deps.auditRepository ?? new InMemoryAuditRepository();
  const auditService = new AuditService(auditRepository);

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(httpLoggerMiddleware);

  // Unauthenticated infrastructure endpoints
  app.use('/health', createHealthRouter(deps.readinessProbes));

  // Versioned API surface (kept backward-compatible for React Web & Flutter Mobile)
  app.use(
    '/api/v1',
    createV1Router({
      tenantDirectory,
      taskRepository,
      auditService,
    }),
  );

  // Uniform RFC 7807 fallbacks
  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}

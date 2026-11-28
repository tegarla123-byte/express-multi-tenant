import type { IamTokenVerifier } from '@emt/iam-client';
import { Router } from 'express';
import type { AuditService } from '../infrastructure/audit/audit.service.js';
import { createAuditRouter } from '../modules/audit/audit.routes.js';
import { OrganizationController } from '../modules/organizations/org.controller.js';
import {
  createMeRouter,
  createOrganizationRouter,
} from '../modules/organizations/org.routes.js';
import { OrganizationService } from '../modules/organizations/org.service.js';
import { TaskController } from '../modules/tasks/task.controller.js';
import { createTaskRouter } from '../modules/tasks/task.routes.js';
import { TaskService } from '../modules/tasks/task.service.js';
import type { TaskRepository } from '../modules/tasks/task.repository.js';
import {
  createAuthMiddleware,
  createTenantContextMiddleware,
} from '../tenancy/tenant-middleware.js';
import type { TenantDirectory } from '../tenancy/tenant-store.js';

export interface V1RouterDependencies {
  tenantDirectory: TenantDirectory;
  tokenVerifier?: IamTokenVerifier;
  taskRepository: TaskRepository;
  auditService: AuditService;
}

export function createV1Router(deps: V1RouterDependencies): Router {
  const router = Router();

  const authOnly = createAuthMiddleware(deps.tenantDirectory, deps.tokenVerifier);
  const tenantScoped = createTenantContextMiddleware(deps.tenantDirectory, deps.tokenVerifier);

  const orgService = new OrganizationService(deps.tenantDirectory);
  const orgController = new OrganizationController(orgService);

  const taskService = new TaskService(
    deps.taskRepository,
    deps.tenantDirectory,
    deps.auditService,
  );
  const taskController = new TaskController(taskService);

  // User-scoped endpoints (authenticated, no X-Org-Id required yet)
  router.use('/me', authOnly, createMeRouter(orgController));

  // Tenant-scoped endpoints (authenticated + verified active (userId, orgId, APP_ID) access)
  router.use('/organizations', tenantScoped, createOrganizationRouter(orgController));
  router.use('/tasks', tenantScoped, createTaskRouter(taskController));
  router.use('/audit-logs', tenantScoped, createAuditRouter(deps.auditService));

  return router;
}

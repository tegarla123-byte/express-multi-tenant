import { Router } from 'express';
import { asyncHandler } from '../../common/http/async-handler.js';
import { validate } from '../../common/middleware/validate.js';
import { requirePermission } from '../../tenancy/require-permission.js';
import { AuditController, listAuditLogsQuerySchema } from './audit.controller.js';
import type { AuditService } from '../../infrastructure/audit/audit.service.js';

export function createAuditRouter(auditService: AuditService): Router {
  const router = Router();
  const controller = new AuditController(auditService);

  router.get(
    '/',
    requirePermission('audit:read'),
    validate({ query: listAuditLogsQuerySchema }),
    asyncHandler(controller.list),
  );

  return router;
}

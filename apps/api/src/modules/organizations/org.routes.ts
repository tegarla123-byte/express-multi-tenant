import { Router } from 'express';
import { asyncHandler } from '../../common/http/async-handler.js';
import { requirePermission } from '../../tenancy/require-permission.js';
import type { OrganizationController } from './org.controller.js';

export function createMeRouter(controller: OrganizationController): Router {
  const router = Router();
  router.get('/organizations', asyncHandler(controller.listMine));
  return router;
}

export function createOrganizationRouter(controller: OrganizationController): Router {
  const router = Router();
  router.get('/current', requirePermission('org:read'), asyncHandler(controller.getCurrent));
  return router;
}

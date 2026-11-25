import { Router } from 'express';
import { asyncHandler } from '../../common/http/async-handler.js';
import { HealthController, type ReadinessProbe } from './health.controller.js';

export function createHealthRouter(probes: ReadinessProbe[] = []): Router {
  const router = Router();
  const controller = new HealthController(probes);

  router.get('/live', controller.live);
  router.get('/ready', asyncHandler(controller.ready));

  return router;
}

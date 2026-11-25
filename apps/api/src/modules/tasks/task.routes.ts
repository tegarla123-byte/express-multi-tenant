import { Router } from 'express';
import { asyncHandler } from '../../common/http/async-handler.js';
import { validate } from '../../common/middleware/validate.js';
import { requirePermission } from '../../tenancy/require-permission.js';
import type { TaskController } from './task.controller.js';
import {
  createTaskBodySchema,
  listTasksQuerySchema,
  taskIdParamsSchema,
  updateTaskBodySchema,
} from './task.schema.js';

export function createTaskRouter(controller: TaskController): Router {
  const router = Router();

  router.get(
    '/',
    requirePermission('tasks:read'),
    validate({ query: listTasksQuerySchema }),
    asyncHandler(controller.list),
  );

  router.post(
    '/',
    requirePermission('tasks:write'),
    validate({ body: createTaskBodySchema }),
    asyncHandler(controller.create),
  );

  router.get(
    '/:taskId',
    requirePermission('tasks:read'),
    validate({ params: taskIdParamsSchema }),
    asyncHandler(controller.getById),
  );

  router.patch(
    '/:taskId',
    requirePermission('tasks:write'),
    validate({ params: taskIdParamsSchema, body: updateTaskBodySchema }),
    asyncHandler(controller.update),
  );

  router.delete(
    '/:taskId',
    requirePermission('tasks:delete'),
    validate({ params: taskIdParamsSchema }),
    asyncHandler(controller.remove),
  );

  return router;
}

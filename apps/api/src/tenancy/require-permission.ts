import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError } from '../common/errors/app-error.js';
import { hasPermission, type Permission } from './permissions.js';
import { getTenantContext } from './tenant-context.js';

/**
 * Enforces permission-based RBAC against the active tenant membership.
 * Always prefer `requirePermission('tasks:write')` over hardcoding role checks.
 */
export function requirePermission(permission: Permission): RequestHandler {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    const ctx = getTenantContext();
    if (!hasPermission(ctx.role, permission)) {
      next(new ForbiddenError(`Missing required permission: ${permission}`));
      return;
    }
    next();
  };
}

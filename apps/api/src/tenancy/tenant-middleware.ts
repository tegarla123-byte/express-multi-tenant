import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from '../common/errors/app-error.js';
import { env } from '../config/env.js';
import { getPermissionsForRole } from './permissions.js';
import { runWithTenantContext } from './tenant-context.js';
import type { TenantDirectory } from './tenant-store.js';

export const TENANT_HEADER = 'x-org-id';
export const USER_HEADER = 'x-user-id';

async function resolveAuthenticatedUserId(req: Request): Promise<string> {
  if (env.AUTH_MODE === 'header') {
    const headerUserId = req.header(USER_HEADER)?.trim();
    if (!headerUserId) {
      throw new UnauthorizedError(`Missing ${USER_HEADER} authentication header.`);
    }
    return headerUserId;
  }

  // Production JWT / JWKS verification hook (implemented in Roadmap Module 03 with `jose`)
  const authHeader = req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or malformed Bearer token.');
  }

  throw new UnauthorizedError(
    'JWT verification is not wired yet. Configure jose JWKS verifier for AUTH_MODE="jwt".',
  );
}

/**
 * Authenticates the caller without requiring an active organization header.
 * Used for endpoints like `GET /api/v1/me/organizations` where the user selects a tenant.
 */
export function createAuthMiddleware(directory: TenantDirectory): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    void (async () => {
      const userId = await resolveAuthenticatedUserId(req);
      const user = await directory.findUserById(userId);
      if (!user) {
        throw new UnauthorizedError('Authenticated user was not found.');
      }
      req.headers['x-authenticated-user-id'] = user.id;
      next();
    })().catch(next);
  };
}

/**
 * Defense-in-Depth Layer 1:
 * 1. Authenticates the caller.
 * 2. Requires `X-Org-Id` header.
 * 3. Verifies an ACTIVE membership linking `(userId, orgId)` in the database.
 * 4. Runs downstream handlers inside `AsyncLocalStorage` (`TenantContext`).
 *
 * Never trust `X-Org-Id` from request headers or bodies without membership verification.
 */
export function createTenantContextMiddleware(directory: TenantDirectory): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    void (async () => {
      const userId = await resolveAuthenticatedUserId(req);
      const user = await directory.findUserById(userId);
      if (!user) {
        throw new UnauthorizedError('Authenticated user was not found.');
      }

      const tenantId = req.header(TENANT_HEADER)?.trim();
      if (!tenantId) {
        throw new BadRequestError(`Missing required ${TENANT_HEADER} header.`);
      }

      const membership = await directory.findActiveMembership(user.id, tenantId);
      if (!membership) {
        throw new ForbiddenError('You do not have active access to the requested organization.');
      }

      const ipAddress = req.ip ?? req.socket.remoteAddress ?? null;
      const userAgent = req.header('user-agent') ?? null;

      runWithTenantContext(
        {
          tenantId: membership.organizationId,
          userId: user.id,
          userEmail: user.email,
          role: membership.role,
          permissions: getPermissionsForRole(membership.role),
          requestId: req.requestId,
          ipAddress,
          userAgent,
        },
        () => {
          next();
        },
      );
    })().catch(next);
  };
}

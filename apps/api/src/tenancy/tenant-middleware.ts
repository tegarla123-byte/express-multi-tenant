import type { IamTokenVerifier } from '@emt/iam-client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from '../common/errors/app-error.js';
import { env } from '../config/env.js';
import { getPermissionsForRole, type Permission, type TenantRole } from './permissions.js';
import { runWithTenantContext } from './tenant-context.js';
import type { TenantDirectory } from './tenant-store.js';

export const TENANT_HEADER = 'x-org-id';
export const USER_HEADER = 'x-user-id';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

async function resolveHeaderUserId(req: Request): Promise<string> {
  if (env.AUTH_MODE !== 'header') {
    throw new UnauthorizedError('Bearer token is required when AUTH_MODE="jwt".');
  }
  const headerUserId = req.header(USER_HEADER)?.trim();
  if (!headerUserId) {
    throw new UnauthorizedError(`Missing ${USER_HEADER} authentication header.`);
  }
  return headerUserId;
}

/**
 * Authenticates the caller without requiring an active organization header.
 * Used for endpoints like `GET /api/v1/me/organizations`.
 */
export function createAuthMiddleware(
  directory: TenantDirectory,
  tokenVerifier?: IamTokenVerifier,
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    void (async () => {
      const bearer = extractBearerToken(req);
      if (bearer && tokenVerifier) {
        try {
          const claims = await tokenVerifier.verifyScopedToken(bearer);
          req.headers['x-authenticated-user-id'] = claims.sub;
          next();
          return;
        } catch {
          throw new UnauthorizedError('Invalid or expired IAM access token.');
        }
      }

      const userId = await resolveHeaderUserId(req);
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
 * Defense-in-Depth Layer 1 (Model 3 / IdAMAN-aware):
 *
 * Path A — RS256 Scoped IAM JWT (`Authorization: Bearer <token>`):
 *   1. Verifies signature locally against `apps/iam`'s `/.well-known/jwks.json` (zero hot-path network hop).
 *   2. Enforces `aud === APP_ID` and `appId === APP_ID` (blocks tokens minted for other apps like `app-finance`).
 *   3. Verifies `X-Org-Id` (if supplied) matches `token.orgId`.
 *   4. Binds `TenantContext` into `AsyncLocalStorage`.
 *
 * Path B — Local Dev/Test Header Mode (`AUTH_MODE=header`, no Bearer token):
 *   1. Authenticates `X-User-Id` and requires `X-Org-Id`.
 *   2. Verifies active `(userId, orgId, appId)` membership via `TenantDirectory` (remote `apps/iam` or in-memory test double).
 *   3. Binds `TenantContext` into `AsyncLocalStorage`.
 */
export function createTenantContextMiddleware(
  directory: TenantDirectory,
  tokenVerifier?: IamTokenVerifier,
): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    void (async () => {
      const ipAddress = req.ip ?? req.socket.remoteAddress ?? null;
      const userAgent = req.header('user-agent') ?? null;
      const headerOrgId = req.header(TENANT_HEADER)?.trim();

      // Path A: Scoped RS256 IAM JWT (Model 3 hot path — verified offline via JWKS)
      const bearer = extractBearerToken(req);
      if (bearer) {
        if (!tokenVerifier) {
          throw new UnauthorizedError('IAM JWKS token verifier is not configured.');
        }

        let claims;
        try {
          claims = await tokenVerifier.verifyScopedToken(bearer);
        } catch {
          throw new UnauthorizedError(
            'Invalid, expired, or wrong-application IAM access token.',
          );
        }

        if (headerOrgId && headerOrgId !== claims.orgId) {
          throw new ForbiddenError(
            'X-Org-Id header does not match the organization scoped in the IAM access token.',
          );
        }

        runWithTenantContext(
          {
            tenantId: claims.orgId,
            userId: claims.sub,
            userEmail: claims.email,
            role: claims.role as TenantRole,
            permissions: claims.permissions as readonly Permission[],
            requestId: req.requestId,
            ipAddress,
            userAgent,
          },
          () => {
            next();
          },
        );
        return;
      }

      // Path B: Header mode (local dev / unit tests)
      const userId = await resolveHeaderUserId(req);
      const user = await directory.findUserById(userId);
      if (!user) {
        throw new UnauthorizedError('Authenticated user was not found.');
      }

      if (!headerOrgId) {
        throw new BadRequestError(`Missing required ${TENANT_HEADER} header.`);
      }

      const membership = await directory.findActiveMembership(user.id, headerOrgId);
      if (!membership) {
        throw new ForbiddenError('You do not have active access to the requested organization.');
      }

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

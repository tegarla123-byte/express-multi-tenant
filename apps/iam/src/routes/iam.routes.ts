import { Router } from 'express';
import { z } from 'zod';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../common/errors.js';
import { asyncHandler, sendSuccess, validate } from '../common/middleware.js';
import { iamEnv } from '../config/env.js';
import type { IamKeyManager } from '../crypto/signing-keys.js';
import type { IamDirectory } from '../directory/iam-directory.js';

const meOrgsQuerySchema = z.object({
  appId: z.string().min(1, 'appId is required'),
});

const tokenExchangeBodySchema = z.object({
  organizationId: z.string().min(1, 'organizationId is required'),
  appId: z.string().min(1, 'appId is required'),
});

const accessCheckQuerySchema = z.object({
  userId: z.string().min(1),
  organizationId: z.string().min(1),
  appId: z.string().min(1),
});

function resolveCallerUserId(headerValue: string | undefined): string {
  const userId = headerValue?.trim();
  if (!userId) {
    throw new UnauthorizedError('Missing x-user-id authentication header.');
  }
  return userId;
}

export function createIamV1Router(
  directory: IamDirectory,
  keyManager: IamKeyManager,
): Router {
  const router = Router();

  router.get(
    '/applications',
    asyncHandler(async (_req, res) => {
      const apps = await directory.listApplications();
      sendSuccess(res, apps);
    }),
  );

  router.get(
    '/me/organizations',
    validate({ query: meOrgsQuerySchema }),
    asyncHandler(async (req, res) => {
      const userId = resolveCallerUserId(req.header('x-user-id'));
      const user = await directory.findUserById(userId);
      if (!user) {
        throw new UnauthorizedError('Authenticated user was not found.');
      }

      const { appId } = req.query as unknown as z.infer<typeof meOrgsQuerySchema>;
      const app = await directory.findApplicationById(appId);
      if (!app) {
        throw new NotFoundError(`Registered application '${appId}' was not found.`);
      }

      const organizations = await directory.listUserOrganizationsForApp(user.id, appId);
      sendSuccess(res, organizations);
    }),
  );

  /**
   * Exchanges caller identity + (organizationId, appId) for a short-lived RS256 Scoped JWT.
   * Consuming apps verify this token locally via `GET /.well-known/jwks.json`.
   */
  router.post(
    '/tokens/exchange',
    validate({ body: tokenExchangeBodySchema }),
    asyncHandler(async (req, res) => {
      const userId = resolveCallerUserId(req.header('x-user-id'));
      const body = req.body as z.infer<typeof tokenExchangeBodySchema>;

      const app = await directory.findApplicationById(body.appId);
      if (!app) {
        throw new NotFoundError(`Registered application '${body.appId}' was not found.`);
      }

      const access = await directory.checkAccess(userId, body.organizationId, body.appId);
      if (!access.user) {
        throw new UnauthorizedError('Authenticated user was not found.');
      }

      if (!access.allowed || !access.organization || !access.membership) {
        throw new ForbiddenError(
          `You do not have active access to organization '${body.organizationId}' in application '${body.appId}'.`,
        );
      }

      const accessToken = await keyManager.signScopedToken({
        userId: access.user.id,
        email: access.user.email,
        organizationId: access.organization.id,
        appId: body.appId,
        role: access.membership.role,
        permissions: access.membership.permissions,
        issuer: iamEnv.IAM_ISSUER,
        ttlSeconds: iamEnv.SCOPED_TOKEN_TTL_SECONDS,
      });

      sendSuccess(res, {
        accessToken,
        tokenType: 'Bearer' as const,
        expiresInSeconds: iamEnv.SCOPED_TOKEN_TTL_SECONDS,
        organization: access.organization,
        membership: {
          userId: access.user.id,
          appId: body.appId,
          role: access.membership.role,
          permissions: access.membership.permissions,
        },
      });
    }),
  );

  /**
   * Service-to-service 3D access check: `(userId, organizationId, appId) -> allowed + role/permissions`.
   */
  router.get(
    '/access/check',
    validate({ query: accessCheckQuerySchema }),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as z.infer<typeof accessCheckQuerySchema>;
      const result = await directory.checkAccess(
        query.userId,
        query.organizationId,
        query.appId,
      );
      sendSuccess(res, result);
    }),
  );

  router.get(
    '/users/:userId',
    asyncHandler(async (req, res) => {
      const user = await directory.findUserById(req.params.userId ?? '');
      if (!user) {
        throw new NotFoundError('User was not found.');
      }
      sendSuccess(res, user);
    }),
  );

  router.get(
    '/organizations/:organizationId',
    asyncHandler(async (req, res) => {
      const org = await directory.findOrganizationById(req.params.organizationId ?? '');
      if (!org) {
        throw new NotFoundError('Organization was not found.');
      }
      sendSuccess(res, org);
    }),
  );

  return router;
}

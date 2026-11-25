import type { Request } from 'express';
import { pinoHttp } from 'pino-http';
import { logger } from '../../config/logger.js';
import { getOptionalTenantContext } from '../../tenancy/tenant-context.js';

export const httpLoggerMiddleware = pinoHttp({
  logger,
  genReqId: (req) => (req as Request).requestId,
  customProps: () => {
    const tenant = getOptionalTenantContext();
    return tenant
      ? {
          tenantId: tenant.tenantId,
          actorId: tenant.userId,
        }
      : {};
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});

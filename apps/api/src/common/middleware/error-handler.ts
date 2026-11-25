import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { getOptionalTenantContext } from '../../tenancy/tenant-context.js';
import { AppError } from '../errors/app-error.js';
import { sendProblem } from '../http/response.js';

interface PrismaKnownErrorLike {
  code?: string;
  meta?: Record<string, unknown>;
}

function mapPrismaError(err: unknown): AppError | null {
  if (!err || typeof err !== 'object' || !('code' in err)) {
    return null;
  }

  const prismaErr = err as PrismaKnownErrorLike;
  switch (prismaErr.code) {
    case 'P2002':
      return new AppError({
        code: 'CONFLICT',
        title: 'Conflict',
        statusCode: 409,
        detail: 'A record with this unique value already exists in the current organization.',
        cause: err,
      });
    case 'P2025':
      return new AppError({
        code: 'NOT_FOUND',
        title: 'Not Found',
        statusCode: 404,
        detail: 'The requested record was not found.',
        cause: err,
      });
    case 'P2003':
      return new AppError({
        code: 'BAD_REQUEST',
        title: 'Invalid Reference',
        statusCode: 400,
        detail: 'One or more referenced records do not exist.',
        cause: err,
      });
    default:
      return null;
  }
}

export const errorHandlerMiddleware: ErrorRequestHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const requestId = req.requestId || 'unknown';
  const tenant = getOptionalTenantContext();

  if (err instanceof AppError) {
    logger.warn(
      {
        requestId,
        tenantId: tenant?.tenantId,
        actorId: tenant?.userId,
        code: err.code,
        statusCode: err.statusCode,
        path: req.originalUrl,
      },
      err.detail,
    );

    sendProblem(res, {
      type: `https://api.example.com/problems/${err.code.toLowerCase()}`,
      title: err.title,
      status: err.statusCode,
      detail: err.detail,
      code: err.code,
      instance: req.originalUrl,
      requestId,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
      code: issue.code,
    }));

    sendProblem(res, {
      type: 'https://api.example.com/problems/validation_error',
      title: 'Validation Failed',
      status: 400,
      detail: 'Request validation failed.',
      code: 'VALIDATION_ERROR',
      instance: req.originalUrl,
      requestId,
      errors,
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    sendProblem(res, {
      type: 'https://api.example.com/problems/invalid_json',
      title: 'Invalid JSON',
      status: 400,
      detail: 'The request body contains malformed JSON.',
      code: 'INVALID_JSON',
      instance: req.originalUrl,
      requestId,
    });
    return;
  }

  const mappedPrisma = mapPrismaError(err);
  if (mappedPrisma) {
    sendProblem(res, {
      type: `https://api.example.com/problems/${mappedPrisma.code.toLowerCase()}`,
      title: mappedPrisma.title,
      status: mappedPrisma.statusCode,
      detail: mappedPrisma.detail,
      code: mappedPrisma.code,
      instance: req.originalUrl,
      requestId,
    });
    return;
  }

  logger.error(
    {
      err,
      requestId,
      tenantId: tenant?.tenantId,
      actorId: tenant?.userId,
      path: req.originalUrl,
    },
    'Unhandled application error',
  );

  sendProblem(res, {
    type: 'https://api.example.com/problems/internal_server_error',
    title: 'Internal Server Error',
    status: 500,
    detail:
      env.NODE_ENV === 'production'
        ? 'An unexpected error occurred.'
        : err instanceof Error
          ? err.message
          : 'An unexpected error occurred.',
    code: 'INTERNAL_SERVER_ERROR',
    instance: req.originalUrl,
    requestId,
  });
};

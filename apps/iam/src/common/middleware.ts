import crypto from 'node:crypto';
import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  RequestHandler,
  Response,
} from 'express';
import type { ZodType } from 'zod';
import { iamEnv } from '../config/env.js';
import { logger } from '../config/logger.js';
import { BadRequestError, IamAppError } from './errors.js';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id')?.trim();
  const requestId = incoming || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({
    data,
    meta: {
      requestId: res.req.requestId,
    },
  });
}

export function validate(schemas: {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}): RequestHandler {
  return (req, _res, next) => {
    const errors: Array<{ field: string; message: string; code?: string }> = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            field: ['params', ...issue.path].join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        req.params = parsed.data as Request['params'];
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            field: ['query', ...issue.path].join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        req.query = parsed.data as Request['query'];
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          errors.push({
            field: issue.path.length > 0 ? issue.path.join('.') : 'body',
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        req.body = parsed.data;
      }
    }

    if (errors.length > 0) {
      next(new BadRequestError('Request validation failed.', errors));
      return;
    }

    next();
  };
}

export function notFoundMiddleware(req: Request, res: Response): void {
  res
    .status(404)
    .type('application/problem+json')
    .json({
      type: 'https://iam.example.com/problems/not_found',
      title: 'Not Found',
      status: 404,
      detail: `Route ${req.method} ${req.originalUrl} was not found.`,
      code: 'NOT_FOUND',
      instance: req.originalUrl,
      requestId: req.requestId || 'unknown',
    });
}

export const errorHandlerMiddleware: ErrorRequestHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const requestId = req.requestId || 'unknown';

  if (err instanceof IamAppError) {
    res
      .status(err.statusCode)
      .type('application/problem+json')
      .json({
        type: `https://iam.example.com/problems/${err.code.toLowerCase()}`,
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

  logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled IAM error');
  res
    .status(500)
    .type('application/problem+json')
    .json({
      type: 'https://iam.example.com/problems/internal_server_error',
      title: 'Internal Server Error',
      status: 500,
      detail:
        iamEnv.NODE_ENV === 'production'
          ? 'An unexpected error occurred.'
          : err instanceof Error
            ? err.message
            : 'An unexpected error occurred.',
      code: 'INTERNAL_SERVER_ERROR',
      instance: req.originalUrl,
      requestId,
    });
};

import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AnyZodObject, ZodSchema } from 'zod';
import { ValidationError } from '../errors/app-error.js';

export interface ValidationSchemas {
  body?: ZodSchema;
  query?: AnyZodObject | ZodSchema;
  params?: AnyZodObject | ZodSchema;
}

/**
 * Validates `req.body`, `req.query`, and/or `req.params` using Zod schemas
 * and replaces them with parsed, type-coerced values before entering the controller.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const fieldErrors: Array<{ field: string; message: string; code?: string }> = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors.push({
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
          fieldErrors.push({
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
          fieldErrors.push({
            field: issue.path.length > 0 ? issue.path.join('.') : 'body',
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        req.body = parsed.data;
      }
    }

    if (fieldErrors.length > 0) {
      next(new ValidationError(fieldErrors));
      return;
    }

    next();
  };
}

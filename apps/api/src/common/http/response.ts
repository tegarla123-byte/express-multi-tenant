import type { Response } from 'express';
import type { FieldError } from '../errors/app-error.js';

/**
 * RFC 7807 Problem Details for HTTP APIs.
 * Kept stable across releases so Web (React) and Mobile (Flutter) clients
 * can rely on one uniform error contract.
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  instance: string;
  requestId: string;
  errors?: FieldError[];
}

export interface ApiSuccessMeta {
  requestId: string;
  nextCursor?: string | null;
  hasMore?: boolean;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Omit<ApiSuccessMeta, 'requestId'>,
): void {
  const requestId = res.req.requestId;
  res.status(statusCode).json({
    data,
    meta: {
      requestId,
      ...meta,
    },
  });
}

export function sendProblem(res: Response, problem: ProblemDetails): void {
  res.status(problem.status).type('application/problem+json').json(problem);
}

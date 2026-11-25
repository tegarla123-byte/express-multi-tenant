import type { Request, Response } from 'express';
import { sendProblem } from '../http/response.js';

export function notFoundMiddleware(req: Request, res: Response): void {
  sendProblem(res, {
    type: 'https://api.example.com/problems/not_found',
    title: 'Not Found',
    status: 404,
    detail: `Route ${req.method} ${req.originalUrl} was not found.`,
    code: 'NOT_FOUND',
    instance: req.originalUrl,
    requestId: req.requestId || 'unknown',
  });
}

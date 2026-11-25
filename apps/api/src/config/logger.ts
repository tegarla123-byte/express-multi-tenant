import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.resolvedLogLevel,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'passwordHash',
      'token',
      'accessToken',
      'refreshToken',
      'secret',
      'apiKey',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'express-multi-tenant-api',
    env: env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

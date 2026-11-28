import pino from 'pino';
import { iamEnv } from './env.js';

export const logger = pino({
  level: iamEnv.resolvedLogLevel,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'accessToken', 'privateKey'],
    censor: '[REDACTED]',
  },
  base: {
    service: 'express-multi-tenant-iam',
    env: iamEnv.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

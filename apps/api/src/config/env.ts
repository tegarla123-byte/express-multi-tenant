import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  AUTH_MODE: z.enum(['header', 'jwt']).default('header'),
  APP_ID: z.string().min(1).default('app-tasks'),
  IAM_MODE: z.enum(['remote', 'local']).optional(),
  IAM_BASE_URL: z.string().url().default('http://localhost:3001'),
  IAM_ISSUER: z.string().default('https://iam.local'),
  IAM_SERVICE_KEY: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
});

export type Env = z.infer<typeof envSchema> & {
  corsOrigins: string[];
  resolvedIamMode: 'remote' | 'local';
  resolvedLogLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
};

export function parseEnv(rawEnv: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const parsed = result.data;

  if (parsed.NODE_ENV === 'production' && parsed.AUTH_MODE === 'header') {
    throw new Error(
      'Invalid environment configuration: AUTH_MODE="header" is forbidden in production. Use AUTH_MODE="jwt".',
    );
  }

  const resolvedIamMode = parsed.IAM_MODE ?? (parsed.NODE_ENV === 'test' ? 'local' : 'remote');

  if (parsed.NODE_ENV === 'production' && resolvedIamMode === 'local') {
    throw new Error(
      'Invalid environment configuration: IAM_MODE="local" is forbidden in production. Use IAM_MODE="remote".',
    );
  }

  const resolvedLogLevel =
    parsed.LOG_LEVEL ??
    (parsed.NODE_ENV === 'test' ? 'silent' : parsed.NODE_ENV === 'production' ? 'info' : 'debug');

  const corsOrigins = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...parsed,
    corsOrigins,
    resolvedIamMode,
    resolvedLogLevel,
  };
}

export const env: Env = parseEnv();

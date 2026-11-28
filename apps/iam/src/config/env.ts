import 'dotenv/config';
import { z } from 'zod';

const iamEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  IAM_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  AUTH_MODE: z.enum(['header', 'jwt']).default('header'),
  IAM_ISSUER: z.string().default('https://iam.local'),
  SCOPED_TOKEN_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
});

export type IamEnv = z.infer<typeof iamEnvSchema> & {
  corsOrigins: string[];
  resolvedLogLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
};

export function parseIamEnv(rawEnv: NodeJS.ProcessEnv = process.env): IamEnv {
  const result = iamEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid IAM environment configuration: ${formatted}`);
  }

  const parsed = result.data;
  if (parsed.NODE_ENV === 'production' && parsed.AUTH_MODE === 'header') {
    throw new Error(
      'Invalid IAM environment configuration: AUTH_MODE="header" is forbidden in production.',
    );
  }

  return {
    ...parsed,
    corsOrigins: parsed.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    resolvedLogLevel:
      parsed.LOG_LEVEL ??
      (parsed.NODE_ENV === 'test' ? 'silent' : parsed.NODE_ENV === 'production' ? 'info' : 'debug'),
  };
}

export const iamEnv = parseIamEnv();

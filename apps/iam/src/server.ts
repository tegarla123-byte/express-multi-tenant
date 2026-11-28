import { createIamApp } from './app.js';
import { iamEnv } from './config/env.js';
import { logger } from './config/logger.js';

const app = createIamApp();

const server = app.listen(iamEnv.IAM_PORT, () => {
  logger.info(
    {
      port: iamEnv.IAM_PORT,
      env: iamEnv.NODE_ENV,
      issuer: iamEnv.IAM_ISSUER,
      scopedTokenTtlSeconds: iamEnv.SCOPED_TOKEN_TTL_SECONDS,
    },
    'IAM service started',
  );
});

let isShuttingDown = false;

function shutdown(signal: string): void {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'IAM shutdown signal received');
  server.close((err) => {
    if (err) {
      logger.error({ err }, 'Error closing IAM server');
      process.exit(1);
    }
    logger.info('IAM server closed cleanly');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('IAM forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

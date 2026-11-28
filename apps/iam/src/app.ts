import cors from 'cors';
import express, { type Express, type Request } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import {
  asyncHandler,
  errorHandlerMiddleware,
  notFoundMiddleware,
  requestIdMiddleware,
  sendSuccess,
} from './common/middleware.js';
import { iamEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { IamKeyManager } from './crypto/signing-keys.js';
import { InMemoryIamDirectory, type IamDirectory } from './directory/iam-directory.js';
import { buildIamOpenApiSpec } from './docs/openapi.js';
import { createIamV1Router } from './routes/iam.routes.js';

export interface IamAppDependencies {
  directory?: IamDirectory;
  keyManager?: IamKeyManager;
}

export function createIamApp(deps: IamAppDependencies = {}): Express {
  const app = express();
  const directory = deps.directory ?? new InMemoryIamDirectory();
  const keyManager = deps.keyManager ?? new IamKeyManager();

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      // Swagger UI initializes inline scripts/styles on `/docs`
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: iamEnv.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as Request).requestId,
    }),
  );

  app.get('/health/live', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'iam',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/health/ready', (_req, res) => {
    sendSuccess(res, {
      status: 'ready',
      service: 'iam',
      timestamp: new Date().toISOString(),
    });
  });

  // Public JWKS endpoint consumed by apps/api and any external application repositories
  app.get(
    '/.well-known/jwks.json',
    asyncHandler(async (_req, res) => {
      const jwks = await keyManager.getJwks();
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.status(200).json(jwks);
    }),
  );

  // OpenAPI 3.1 specification & interactive Swagger UI
  const openApiSpec = buildIamOpenApiSpec(`http://localhost:${iamEnv.IAM_PORT}`);
  app.get('/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/iam/v1', createIamV1Router(directory, keyManager));

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}

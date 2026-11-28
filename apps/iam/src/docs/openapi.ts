export function buildIamOpenApiSpec(serverUrl = 'http://localhost:3001'): Record<string, unknown> {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Multi-Tenant IAM Service (Model 3 / IdAMAN)',
      version: '1.0.0',
      description:
        'Standalone Identity & Access Management service owning Organizations, Registered Applications (App IDs), Users, 3D UserAppMemberships `(userId, organizationId, appId)`, RS256 JWKS (`/.well-known/jwks.json`), and short-lived Scoped JWT token exchange.',
    },
    servers: [{ url: serverUrl, description: 'IAM Service' }],
    tags: [
      { name: 'Health', description: 'Liveness & readiness probes' },
      { name: 'JWKS', description: 'Asymmetric RS256 public keys for offline JWT verification' },
      { name: 'Applications', description: 'Registered consuming applications (App IDs)' },
      { name: 'Tokens', description: 'Short-lived RS256 Tenant+App Scoped JWT issuance' },
      { name: 'Access & Directory', description: '3D membership queries and directory lookups' },
    ],
    components: {
      securitySchemes: {
        DemoUserHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-User-Id',
          description:
            'Local development identity header (`AUTH_MODE=header`). Seeded IDs: `user-alice`, `user-bob`, `user-auditor`, `user-charlie`.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Upstream IdP (AWS Cognito / Keycloak) JWT when `AUTH_MODE=jwt`.',
        },
      },
      schemas: {
        ProblemDetails: {
          type: 'object',
          required: ['type', 'title', 'status', 'detail', 'code', 'instance', 'requestId'],
          properties: {
            type: { type: 'string' },
            title: { type: 'string' },
            status: { type: 'integer' },
            detail: { type: 'string' },
            code: { type: 'string' },
            instance: { type: 'string' },
            requestId: { type: 'string' },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  message: { type: 'string' },
                  code: { type: 'string' },
                },
              },
            },
          },
        },
        IamApplication: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'app-tasks' },
            name: { type: 'string', example: 'Tasks & Operations Portal' },
            slug: { type: 'string', example: 'tasks' },
            description: { type: 'string' },
            permissions: { type: 'array', items: { type: 'string' } },
          },
        },
        IamOrganization: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'org-acme' },
            name: { type: 'string', example: 'Acme Corporation' },
            slug: { type: 'string', example: 'acme' },
            ssoMode: {
              type: 'string',
              enum: ['PASSWORD_ONLY', 'SSO_OPTIONAL', 'SSO_ENFORCED'],
            },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        IamUser: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'user-alice' },
            email: { type: 'string', format: 'email', example: 'alice@acme.test' },
            name: { type: 'string', example: 'Alice Owner' },
          },
        },
        TokenExchangeRequest: {
          type: 'object',
          required: ['organizationId', 'appId'],
          properties: {
            organizationId: { type: 'string', example: 'org-acme' },
            appId: { type: 'string', example: 'app-tasks' },
          },
        },
        TokenExchangeResponse: {
          type: 'object',
          properties: {
            accessToken: {
              type: 'string',
              description: 'RS256-signed Scoped JWT with `aud = appId` and `orgId = organizationId`.',
            },
            tokenType: { type: 'string', enum: ['Bearer'] },
            expiresInSeconds: { type: 'integer', example: 300 },
            organization: { $ref: '#/components/schemas/IamOrganization' },
            membership: {
              type: 'object',
              properties: {
                userId: { type: 'string' },
                appId: { type: 'string' },
                role: { type: 'string', example: 'OWNER' },
                permissions: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
    paths: {
      '/health/live': {
        get: {
          tags: ['Health'],
          summary: 'Liveness probe',
          responses: { '200': { description: 'Service process is alive' } },
        },
      },
      '/health/ready': {
        get: {
          tags: ['Health'],
          summary: 'Readiness probe',
          responses: { '200': { description: 'Service is ready to receive traffic' } },
        },
      },
      '/.well-known/jwks.json': {
        get: {
          tags: ['JWKS'],
          summary: 'Public RS256 JSON Web Key Set',
          description:
            'Consumed and cached by business backends (`apps/api`, `apps/finance`, external repos) to verify Scoped JWTs offline.',
          responses: {
            '200': {
              description: 'JWKS key set',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      keys: { type: 'array', items: { type: 'object' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/iam/v1/applications': {
        get: {
          tags: ['Applications'],
          summary: 'List registered applications (App IDs)',
          responses: {
            '200': {
              description: 'Registered applications',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/IamApplication' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/iam/v1/me/organizations': {
        get: {
          tags: ['Access & Directory'],
          summary: 'List organizations accessible to the caller for a specific appId',
          security: [{ DemoUserHeader: [] }, { BearerAuth: [] }],
          parameters: [
            {
              name: 'appId',
              in: 'query',
              required: true,
              schema: { type: 'string', default: 'app-tasks' },
              description: 'Registered application ID (e.g. `app-tasks` or `app-finance`).',
            },
          ],
          responses: {
            '200': { description: 'Accessible organizations and per-app roles' },
            '401': {
              description: 'Unauthorized',
              content: {
                'application/problem+json': {
                  schema: { $ref: '#/components/schemas/ProblemDetails' },
                },
              },
            },
            '404': { description: 'Application not found' },
          },
        },
      },
      '/iam/v1/tokens/exchange': {
        post: {
          tags: ['Tokens'],
          summary: 'Exchange identity + (organizationId, appId) for an RS256 Scoped JWT',
          security: [{ DemoUserHeader: [] }, { BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TokenExchangeRequest' },
              },
            },
          },
          responses: {
            '200': {
              description: 'Short-lived RS256 Scoped JWT and active org membership',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      data: { $ref: '#/components/schemas/TokenExchangeResponse' },
                    },
                  },
                },
              },
            },
            '401': { description: 'Unauthorized' },
            '403': { description: 'No active membership for (user, organizationId, appId)' },
            '404': { description: 'Registered application not found' },
          },
        },
      },
      '/iam/v1/access/check': {
        get: {
          tags: ['Access & Directory'],
          summary: 'Service-to-service 3D membership & permission check',
          parameters: [
            { name: 'userId', in: 'query', required: true, schema: { type: 'string', example: 'user-bob' } },
            { name: 'organizationId', in: 'query', required: true, schema: { type: 'string', example: 'org-acme' } },
            { name: 'appId', in: 'query', required: true, schema: { type: 'string', example: 'app-tasks' } },
          ],
          responses: { '200': { description: 'Access check result (`allowed: true | false`)' } },
        },
      },
      '/iam/v1/users/{userId}': {
        get: {
          tags: ['Access & Directory'],
          summary: 'Look up user profile by ID',
          parameters: [
            { name: 'userId', in: 'path', required: true, schema: { type: 'string', example: 'user-alice' } },
          ],
          responses: {
            '200': { description: 'User profile' },
            '404': { description: 'User not found' },
          },
        },
      },
      '/iam/v1/organizations/{organizationId}': {
        get: {
          tags: ['Access & Directory'],
          summary: 'Look up organization metadata by ID',
          parameters: [
            { name: 'organizationId', in: 'path', required: true, schema: { type: 'string', example: 'org-acme' } },
          ],
          responses: {
            '200': { description: 'Organization metadata' },
            '404': { description: 'Organization not found' },
          },
        },
      },
    },
  };
}

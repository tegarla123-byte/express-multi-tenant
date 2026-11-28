import { z } from 'zod';
import { env } from '../config/env.js';
import {
  createTaskBodySchema,
  updateTaskBodySchema,
} from '../modules/tasks/task.schema.js';

function zodToOpenApiSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

export function buildApiOpenApiSpec(serverUrl = `http://localhost:${env.PORT}`): Record<string, unknown> {
  const createTaskSchema = zodToOpenApiSchema(createTaskBodySchema);
  const updateTaskSchema = zodToOpenApiSchema(updateTaskBodySchema);

  return {
    openapi: '3.1.0',
    info: {
      title: `Multi-Tenant Business API (${env.APP_ID})`,
      version: '1.0.0',
      description:
        'Versioned `/api/v1` multi-tenant SaaS backend serving React Web and Flutter Mobile. Authenticates short-lived RS256 Scoped JWTs issued by `apps/iam` via JWKS (`aud === APP_ID`) and enforces Defense-in-Depth tenant isolation, RBAC permissions, optimistic locking, cursor pagination, and RFC 7807 Problem Details.',
    },
    servers: [{ url: serverUrl, description: 'Business API' }],
    tags: [
      { name: 'Health', description: 'Liveness & readiness probes' },
      { name: 'Organizations', description: 'User & active tenant context' },
      { name: 'Tasks', description: 'Tenant-scoped tasks with optimistic locking & cursor pagination' },
      { name: 'Audit Logs', description: 'Append-only tenant audit trail (`audit:read`)' },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description:
            'RS256 Scoped JWT obtained from `POST http://localhost:3001/iam/v1/tokens/exchange` with `appId = app-tasks`.',
        },
        DemoUserHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-User-Id',
          description: 'Local dev fallback header (`AUTH_MODE=header`). E.g. `user-alice`, `user-bob`, `user-auditor`, `user-charlie`.',
        },
        OrgIdHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Org-Id',
          description: 'Active organization ID (e.g. `org-acme`, `org-globex`). Must match the JWT `orgId` when BearerAuth is used.',
        },
      },
      schemas: {
        ProblemDetails: {
          type: 'object',
          required: ['type', 'title', 'status', 'detail', 'code', 'instance', 'requestId'],
          properties: {
            type: { type: 'string', example: 'https://api.example.com/problems/validation_error' },
            title: { type: 'string', example: 'Validation Failed' },
            status: { type: 'integer', example: 400 },
            detail: { type: 'string', example: 'Request validation failed.' },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            instance: { type: 'string', example: '/api/v1/tasks' },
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
        CreateTaskRequest: createTaskSchema,
        UpdateTaskRequest: updateTaskSchema,
        TaskDto: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            organizationId: { type: 'string', example: 'org-acme' },
            title: { type: 'string', example: 'Prepare Q4 audit report' },
            description: { type: ['string', 'null'] },
            status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'] },
            assigneeId: { type: ['string', 'null'], example: 'user-bob' },
            version: { type: 'integer', example: 1 },
            createdById: { type: 'string', example: 'user-alice' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        AuditRecordDto: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            organizationId: { type: 'string' },
            actorId: { type: 'string' },
            actorEmail: { type: 'string', format: 'email' },
            action: { type: 'string', example: 'task.updated' },
            resourceType: { type: 'string', example: 'task' },
            resourceId: { type: 'string' },
            beforeState: { type: ['object', 'null'] },
            afterState: { type: ['object', 'null'] },
            ipAddress: { type: ['string', 'null'] },
            userAgent: { type: ['string', 'null'] },
            requestId: { type: 'string' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    paths: {
      '/health/live': {
        get: {
          tags: ['Health'],
          summary: 'Liveness probe',
          responses: { '200': { description: 'Process is alive' } },
        },
      },
      '/health/ready': {
        get: {
          tags: ['Health'],
          summary: 'Readiness probe',
          responses: {
            '200': { description: 'All dependencies healthy' },
            '503': {
              description: 'One or more dependencies unhealthy',
              content: {
                'application/problem+json': {
                  schema: { $ref: '#/components/schemas/ProblemDetails' },
                },
              },
            },
          },
        },
      },
      '/api/v1/me/organizations': {
        get: {
          tags: ['Organizations'],
          summary: 'List organizations accessible to the caller in this app',
          security: [{ BearerAuth: [] }, { DemoUserHeader: [] }],
          responses: {
            '200': { description: 'User organizations list' },
            '401': { description: 'Unauthorized' },
          },
        },
      },
      '/api/v1/organizations/current': {
        get: {
          tags: ['Organizations'],
          summary: 'Get active organization metadata, role, and granted permissions',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          responses: {
            '200': { description: 'Active organization and membership summary' },
            '401': { description: 'Unauthorized' },
            '403': { description: 'Forbidden' },
          },
        },
      },
      '/api/v1/tasks': {
        get: {
          tags: ['Tasks'],
          summary: 'List tasks for the active tenant (cursor-paginated)',
          description: 'Requires `tasks:read` permission.',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          parameters: [
            { name: 'cursor', in: 'query', schema: { type: 'string' }, description: 'Opaque cursor from previous response `meta.nextCursor`' },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'] } },
            { name: 'assigneeId', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            '200': {
              description: 'Cursor-paginated tasks scoped to the active tenant',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      data: { type: 'array', items: { $ref: '#/components/schemas/TaskDto' } },
                      meta: {
                        type: 'object',
                        properties: {
                          requestId: { type: 'string' },
                          nextCursor: { type: ['string', 'null'] },
                          hasMore: { type: 'boolean' },
                        },
                      },
                    },
                  },
                },
              },
            },
            '401': { description: 'Unauthorized' },
            '403': { description: 'Forbidden' },
          },
        },
        post: {
          tags: ['Tasks'],
          summary: 'Create a task in the active tenant',
          description: 'Requires `tasks:write` permission. Validates `assigneeId` belongs to the active organization.',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateTaskRequest' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Created task',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { data: { $ref: '#/components/schemas/TaskDto' } },
                  },
                },
              },
            },
            '400': {
              description: 'Validation error or cross-tenant assignee',
              content: {
                'application/problem+json': {
                  schema: { $ref: '#/components/schemas/ProblemDetails' },
                },
              },
            },
            '403': { description: 'Missing `tasks:write` permission' },
          },
        },
      },
      '/api/v1/tasks/{taskId}': {
        get: {
          tags: ['Tasks'],
          summary: 'Get a task by ID (returns 404 for cross-tenant IDs)',
          description: 'Requires `tasks:read` permission.',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': {
              description: 'Task details',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { data: { $ref: '#/components/schemas/TaskDto' } },
                  },
                },
              },
            },
            '404': { description: 'Task not found in active tenant' },
          },
        },
        patch: {
          tags: ['Tasks'],
          summary: 'Update a task with optimistic locking (`version`)',
          description: 'Requires `tasks:write` permission. Returns `409 Conflict` when `version` is stale.',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UpdateTaskRequest' },
              },
            },
          },
          responses: {
            '200': { description: 'Updated task with incremented `version`' },
            '400': { description: 'Validation error or cross-tenant assignee' },
            '404': { description: 'Task not found in active tenant' },
            '409': {
              description: 'Optimistic locking version conflict',
              content: {
                'application/problem+json': {
                  schema: { $ref: '#/components/schemas/ProblemDetails' },
                },
              },
            },
          },
        },
        delete: {
          tags: ['Tasks'],
          summary: 'Delete a task in the active tenant',
          description: 'Requires `tasks:delete` permission.',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '204': { description: 'Task deleted' },
            '403': { description: 'Missing `tasks:delete` permission' },
            '404': { description: 'Task not found in active tenant' },
          },
        },
      },
      '/api/v1/audit-logs': {
        get: {
          tags: ['Audit Logs'],
          summary: 'List append-only audit logs for the active tenant',
          description: 'Requires `audit:read` permission (`OWNER`, `ADMIN`, or `AUDITOR`).',
          security: [{ BearerAuth: [], OrgIdHeader: [] }, { DemoUserHeader: [], OrgIdHeader: [] }],
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
          ],
          responses: {
            '200': {
              description: 'Tenant-scoped audit entries',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      data: { type: 'array', items: { $ref: '#/components/schemas/AuditRecordDto' } },
                    },
                  },
                },
              },
            },
            '403': { description: 'Missing `audit:read` permission' },
          },
        },
      },
    },
  };
}

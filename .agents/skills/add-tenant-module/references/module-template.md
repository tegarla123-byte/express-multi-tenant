# Tenant Module Reference Templates

Use these concise skeletons when scaffolding `apps/api/src/modules/<domain>/`. Always use `.js` extensions on relative imports (`NodeNext` ESM).

## 1. `<name>.schema.ts`

```ts
import { z } from 'zod';
import { cursorPaginationQuerySchema } from '../../common/http/pagination.js';

export const itemIdParamsSchema = z.object({
  itemId: z.string().min(1),
});

export const listItemsQuerySchema = cursorPaginationQuerySchema.extend({
  // Add optional filter fields here
});

export const createItemBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
});

export type ListItemsQuery = z.infer<typeof listItemsQuerySchema>;
export type CreateItemInput = z.infer<typeof createItemBodySchema>;

export interface ItemEntity {
  id: string;
  organizationId: string;
  name: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemDto {
  id: string;
  organizationId: string;
  name: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export function toItemDto(entity: ItemEntity): ItemDto {
  return {
    id: entity.id,
    organizationId: entity.organizationId,
    name: entity.name,
    createdById: entity.createdById,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}
```

## 2. `<name>.service.ts`

```ts
import { NotFoundError } from '../../common/errors/app-error.js';
import type { AuditService } from '../../infrastructure/audit/audit.service.js';
import { getTenantContext } from '../../tenancy/tenant-context.js';
import type { ItemRepository } from './item.repository.js';
import { toItemDto, type CreateItemInput, type ItemDto } from './item.schema.js';

export class ItemService {
  constructor(
    private readonly repository: ItemRepository,
    private readonly auditService: AuditService,
  ) {}

  public async getById(itemId: string): Promise<ItemDto> {
    const { tenantId } = getTenantContext();
    const item = await this.repository.findById(tenantId, itemId);
    if (!item) {
      throw new NotFoundError('Item was not found.');
    }
    return toItemDto(item);
  }

  public async create(input: CreateItemInput): Promise<ItemDto> {
    const { tenantId, userId } = getTenantContext();
    const created = await this.repository.create({
      organizationId: tenantId,
      name: input.name,
      createdById: userId,
    });
    const dto = toItemDto(created);

    await this.auditService.record({
      action: 'item.created',
      resourceType: 'item',
      resourceId: dto.id,
      beforeState: null,
      afterState: { ...dto },
    });

    return dto;
  }
}
```

## 3. `<name>.routes.ts`

```ts
import { Router } from 'express';
import { asyncHandler } from '../../common/http/async-handler.js';
import { validate } from '../../common/middleware/validate.js';
import { requirePermission } from '../../tenancy/require-permission.js';
import type { ItemController } from './item.controller.js';
import { createItemBodySchema, itemIdParamsSchema, listItemsQuerySchema } from './item.schema.js';

export function createItemRouter(controller: ItemController): Router {
  const router = Router();

  router.get(
    '/',
    requirePermission('items:read'),
    validate({ query: listItemsQuerySchema }),
    asyncHandler(controller.list),
  );

  router.post(
    '/',
    requirePermission('items:write'),
    validate({ body: createItemBodySchema }),
    asyncHandler(controller.create),
  );

  router.get(
    '/:itemId',
    requirePermission('items:read'),
    validate({ params: itemIdParamsSchema }),
    asyncHandler(controller.getById),
  );

  return router;
}
```

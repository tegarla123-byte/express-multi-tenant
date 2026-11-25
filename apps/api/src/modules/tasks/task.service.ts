import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../common/errors/app-error.js';
import type { CursorPage } from '../../common/http/pagination.js';
import type { AuditService } from '../../infrastructure/audit/audit.service.js';
import { getTenantContext } from '../../tenancy/tenant-context.js';
import type { TenantDirectory } from '../../tenancy/tenant-store.js';
import type { TaskRepository } from './task.repository.js';
import {
  toTaskDto,
  type CreateTaskInput,
  type ListTasksQuery,
  type TaskDto,
  type UpdateTaskInput,
} from './task.schema.js';

/**
 * Pure domain service for Tasks.
 * Rule: Services MUST NOT import Express Request/Response types.
 */
export class TaskService {
  constructor(
    private readonly repository: TaskRepository,
    private readonly directory: TenantDirectory,
    private readonly auditService: AuditService,
  ) {}

  public async list(query: ListTasksQuery): Promise<CursorPage<TaskDto>> {
    const { tenantId } = getTenantContext();
    const page = await this.repository.list(tenantId, query);
    return {
      items: page.items.map(toTaskDto),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  public async getById(taskId: string): Promise<TaskDto> {
    const { tenantId } = getTenantContext();
    const task = await this.repository.findById(tenantId, taskId);

    // Return 404 (never 403) when a resource doesn't exist in the caller's tenant
    // to prevent cross-tenant resource ID enumeration.
    if (!task) {
      throw new NotFoundError('Task was not found.');
    }

    return toTaskDto(task);
  }

  public async create(input: CreateTaskInput): Promise<TaskDto> {
    const { tenantId, userId } = getTenantContext();

    if (input.assigneeId) {
      await this.assertAssigneeInTenant(input.assigneeId, tenantId);
    }

    const created = await this.repository.create({
      organizationId: tenantId,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      assigneeId: input.assigneeId ?? null,
      createdById: userId,
    });

    const dto = toTaskDto(created);
    await this.auditService.record({
      action: 'task.created',
      resourceType: 'task',
      resourceId: dto.id,
      beforeState: null,
      afterState: { ...dto },
    });

    return dto;
  }

  public async update(taskId: string, input: UpdateTaskInput): Promise<TaskDto> {
    const { tenantId } = getTenantContext();

    if (input.assigneeId) {
      await this.assertAssigneeInTenant(input.assigneeId, tenantId);
    }

    const result = await this.repository.updateWithOptimisticLock({
      organizationId: tenantId,
      taskId,
      expectedVersion: input.version,
      title: input.title,
      description: input.description,
      status: input.status,
      assigneeId: input.assigneeId,
    });

    if (result.status === 'not_found') {
      throw new NotFoundError('Task was not found.');
    }

    if (result.status === 'version_conflict') {
      throw new ConflictError(
        `Task was modified concurrently (expected version ${input.version}, current version ${result.currentVersion}). Refresh and retry.`,
      );
    }

    const dto = toTaskDto(result.task);
    await this.auditService.record({
      action: 'task.updated',
      resourceType: 'task',
      resourceId: dto.id,
      beforeState: { ...toTaskDto(result.previous) },
      afterState: { ...dto },
    });

    return dto;
  }

  public async delete(taskId: string): Promise<void> {
    const { tenantId } = getTenantContext();
    const deleted = await this.repository.delete(tenantId, taskId);

    if (!deleted) {
      throw new NotFoundError('Task was not found.');
    }

    await this.auditService.record({
      action: 'task.deleted',
      resourceType: 'task',
      resourceId: deleted.id,
      beforeState: { ...toTaskDto(deleted) },
      afterState: null,
    });
  }

  private async assertAssigneeInTenant(assigneeId: string, tenantId: string): Promise<void> {
    const isMember = await this.directory.isActiveMember(assigneeId, tenantId);
    if (!isMember) {
      throw new BadRequestError(
        'Assignee must be an active member of the current organization.',
      );
    }
  }
}

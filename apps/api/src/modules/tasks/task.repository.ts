import crypto from 'node:crypto';
import {
  buildCursorPage,
  decodeCursor,
  type CursorPage,
} from '../../common/http/pagination.js';
import type { ListTasksQuery, TaskEntity, TaskStatus } from './task.schema.js';

export interface CreateTaskRecord {
  organizationId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  createdById: string;
}

export interface UpdateTaskRecord {
  organizationId: string;
  taskId: string;
  expectedVersion: number;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  assigneeId?: string | null;
}

export type UpdateTaskResult =
  | { status: 'updated'; task: TaskEntity; previous: TaskEntity }
  | { status: 'not_found' }
  | { status: 'version_conflict'; currentVersion: number };

export interface TaskRepository {
  list(organizationId: string, query: ListTasksQuery): Promise<CursorPage<TaskEntity>>;
  findById(organizationId: string, taskId: string): Promise<TaskEntity | null>;
  create(record: CreateTaskRecord): Promise<TaskEntity>;
  updateWithOptimisticLock(input: UpdateTaskRecord): Promise<UpdateTaskResult>;
  delete(organizationId: string, taskId: string): Promise<TaskEntity | null>;
}

/**
 * In-memory tenant-scoped TaskRepository.
 * Every query MUST accept and enforce `organizationId` so cross-tenant reads
 * or mutations are structurally impossible even before PostgreSQL RLS is added.
 */
export class InMemoryTaskRepository implements TaskRepository {
  private tasks = new Map<string, TaskEntity>();
  private sequence = 0;

  public reset(): void {
    this.tasks.clear();
    this.sequence = 0;
  }

  public async list(
    organizationId: string,
    query: ListTasksQuery,
  ): Promise<CursorPage<TaskEntity>> {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : null;

    const filtered = Array.from(this.tasks.values())
      .filter((task) => task.organizationId === organizationId)
      .filter((task) => (query.status ? task.status === query.status : true))
      .filter((task) => (query.assigneeId ? task.assigneeId === query.assigneeId : true))
      .sort((a, b) => {
        if (a.createdAt !== b.createdAt) {
          return b.createdAt.localeCompare(a.createdAt);
        }
        return b.id.localeCompare(a.id);
      });

    const afterCursor = decodedCursor
      ? filtered.filter(
          (task) =>
            task.createdAt < decodedCursor.createdAt ||
            (task.createdAt === decodedCursor.createdAt && task.id < decodedCursor.id),
        )
      : filtered;

    return buildCursorPage(afterCursor.slice(0, query.limit + 1), query.limit);
  }

  public async findById(organizationId: string, taskId: string): Promise<TaskEntity | null> {
    const task = this.tasks.get(taskId);
    if (!task || task.organizationId !== organizationId) {
      return null;
    }
    return { ...task };
  }

  public async create(record: CreateTaskRecord): Promise<TaskEntity> {
    this.sequence += 1;
    const now = new Date(Date.now() + this.sequence).toISOString();
    const task: TaskEntity = {
      id: crypto.randomUUID(),
      organizationId: record.organizationId,
      title: record.title,
      description: record.description,
      status: record.status,
      assigneeId: record.assigneeId,
      version: 1,
      createdById: record.createdById,
      createdAt: now,
      updatedAt: now,
    };

    this.tasks.set(task.id, task);
    return { ...task };
  }

  public async updateWithOptimisticLock(input: UpdateTaskRecord): Promise<UpdateTaskResult> {
    const existing = this.tasks.get(input.taskId);
    if (!existing || existing.organizationId !== input.organizationId) {
      return { status: 'not_found' };
    }

    if (existing.version !== input.expectedVersion) {
      return { status: 'version_conflict', currentVersion: existing.version };
    }

    const previous = { ...existing };
    const updated: TaskEntity = {
      ...existing,
      title: input.title ?? existing.title,
      description: input.description !== undefined ? input.description : existing.description,
      status: input.status ?? existing.status,
      assigneeId: input.assigneeId !== undefined ? input.assigneeId : existing.assigneeId,
      version: existing.version + 1,
      updatedAt: new Date().toISOString(),
    };

    this.tasks.set(updated.id, updated);
    return { status: 'updated', task: { ...updated }, previous };
  }

  public async delete(organizationId: string, taskId: string): Promise<TaskEntity | null> {
    const existing = this.tasks.get(taskId);
    if (!existing || existing.organizationId !== organizationId) {
      return null;
    }
    this.tasks.delete(taskId);
    return { ...existing };
  }
}

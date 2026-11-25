import { z } from 'zod';
import { cursorPaginationQuerySchema } from '../../common/http/pagination.js';

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const taskIdParamsSchema = z.object({
  taskId: z.string().min(1, 'taskId is required'),
});

export const listTasksQuerySchema = cursorPaginationQuerySchema.extend({
  status: taskStatusSchema.optional(),
  assigneeId: z.string().min(1).optional(),
});

export const createTaskBodySchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(4000).nullable().optional(),
  status: taskStatusSchema.default('TODO'),
  assigneeId: z.string().min(1).nullable().optional(),
});

export const updateTaskBodySchema = z
  .object({
    version: z.number().int().min(1, 'Current version is required for optimistic locking'),
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    status: taskStatusSchema.optional(),
    assigneeId: z.string().min(1).nullable().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.assigneeId !== undefined,
    {
      message: 'At least one mutable field must be provided.',
    },
  );

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskBodySchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskBodySchema>;

export interface TaskEntity {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  version: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDto {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  assigneeId: string | null;
  version: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export function toTaskDto(entity: TaskEntity): TaskDto {
  return {
    id: entity.id,
    organizationId: entity.organizationId,
    title: entity.title,
    description: entity.description,
    status: entity.status,
    assigneeId: entity.assigneeId,
    version: entity.version,
    createdById: entity.createdById,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}

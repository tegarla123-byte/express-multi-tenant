import { z } from 'zod';

export const taskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

export const createTaskFormSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200, 'Max 200 characters'),
  description: z.string().trim().max(4000, 'Max 4000 characters').optional(),
  status: taskStatusSchema,
});

export type CreateTaskFormValues = z.infer<typeof createTaskFormSchema>;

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

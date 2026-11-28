import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTenant } from '../../app/tenant-provider';
import { apiRequest } from '../../lib/api-client';
import type { CreateTaskFormValues, TaskDto, TaskStatus } from './task.schemas';

export const taskQueryKeys = {
  all: (orgId: string | null) => ['tasks', orgId] as const,
  list: (orgId: string | null, status: TaskStatus | 'ALL') =>
    ['tasks', orgId, 'list', status] as const,
};

export function useInfiniteTasks(status: TaskStatus | 'ALL') {
  const { userId, activeOrgId, accessToken } = useTenant();

  return useInfiniteQuery({
    queryKey: taskQueryKeys.list(activeOrgId, status),
    enabled: Boolean(activeOrgId && accessToken),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) =>
      apiRequest<TaskDto[]>('/api/v1/tasks', {
        auth: { userId, orgId: activeOrgId, accessToken },
        query: {
          limit: 10,
          cursor: pageParam,
          status: status === 'ALL' ? undefined : status,
        },
        signal,
      }),
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
  });
}

export function useCreateTask() {
  const { userId, activeOrgId, accessToken } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTaskFormValues) => {
      const res = await apiRequest<TaskDto>('/api/v1/tasks', {
        method: 'POST',
        auth: { userId, orgId: activeOrgId, accessToken },
        body: {
          title: input.title,
          description: input.description ? input.description : null,
          status: input.status,
        },
      });
      return res.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: taskQueryKeys.all(activeOrgId) });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs', activeOrgId] });
    },
  });
}

export function useUpdateTask() {
  const { userId, activeOrgId, accessToken } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      taskId: string;
      version: number;
      status?: TaskStatus;
      title?: string;
    }) => {
      const res = await apiRequest<TaskDto>(`/api/v1/tasks/${input.taskId}`, {
        method: 'PATCH',
        auth: { userId, orgId: activeOrgId, accessToken },
        body: {
          version: input.version,
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
        },
      });
      return res.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: taskQueryKeys.all(activeOrgId) });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs', activeOrgId] });
    },
  });
}

export function useDeleteTask() {
  const { userId, activeOrgId, accessToken } = useTenant();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (taskId: string) => {
      await apiRequest<void>(`/api/v1/tasks/${taskId}`, {
        method: 'DELETE',
        auth: { userId, orgId: activeOrgId, accessToken },
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: taskQueryKeys.all(activeOrgId) });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs', activeOrgId] });
    },
  });
}

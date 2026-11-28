import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTenant } from '../../app/tenant-provider';
import { Can } from '../../components/Can';
import { ProblemBanner } from '../../components/ProblemBanner';
import { isApiError } from '../../lib/problem-details';
import {
  useCreateTask,
  useDeleteTask,
  useInfiniteTasks,
  useUpdateTask,
} from './task.api';
import {
  createTaskFormSchema,
  type CreateTaskFormValues,
  type TaskStatus,
} from './task.schemas';

export function TasksPage() {
  const { activeOrgId } = useTenant();
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [mutationError, setMutationError] = useState<unknown>(null);

  const tasksQuery = useInfiniteTasks(statusFilter);
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTaskFormValues>({
    resolver: zodResolver(createTaskFormSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'TODO',
    },
  });

  const onSubmit = async (values: CreateTaskFormValues) => {
    setMutationError(null);
    try {
      await createTask.mutateAsync(values);
      reset();
    } catch (err) {
      setMutationError(err);
    }
  };

  const handleStatusChange = async (
    taskId: string,
    version: number,
    nextStatus: TaskStatus,
  ) => {
    setMutationError(null);
    try {
      await updateTask.mutateAsync({ taskId, version, status: nextStatus });
    } catch (err) {
      setMutationError(err);
    }
  };

  const handleDelete = async (taskId: string) => {
    setMutationError(null);
    try {
      await deleteTask.mutateAsync(taskId);
    } catch (err) {
      setMutationError(err);
    }
  };

  const tasks = tasksQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const isConflict = isApiError(mutationError) && mutationError.status === 409;

  if (!activeOrgId) {
    return <div className="empty-state">Select an organization to manage tasks.</div>;
  }

  return (
    <div>
      <ProblemBanner
        error={mutationError}
        onDismiss={() => setMutationError(null)}
        actionLabel={isConflict ? 'Refresh Latest Tasks' : undefined}
        onAction={
          isConflict
            ? () => {
                setMutationError(null);
                void tasksQuery.refetch();
              }
            : undefined
        }
      />

      <Can
        permission="tasks:write"
        fallback={
          <div className="card">
            <p className="empty-state">
              Your current role has read-only access to tasks in this organization.
            </p>
          </div>
        }
      >
        <section className="card" aria-label="Create Task">
          <div className="card-header">
            <h2>Create Task</h2>
          </div>
          <form className="form-grid" onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="form-row">
              <div className="field">
                <label htmlFor="task-title">Title</label>
                <input
                  id="task-title"
                  className="input"
                  placeholder="e.g. Prepare SOC 2 audit evidence"
                  {...register('title')}
                />
                {errors.title ? <span className="field-error">{errors.title.message}</span> : null}
              </div>

              <div className="field">
                <label htmlFor="task-status">Status</label>
                <select id="task-status" className="select" {...register('status')}>
                  <option value="TODO">TODO</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="DONE">DONE</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="task-description">Description (optional)</label>
              <textarea
                id="task-description"
                className="textarea"
                rows={2}
                placeholder="Context or acceptance criteria..."
                {...register('description')}
              />
              {errors.description ? (
                <span className="field-error">{errors.description.message}</span>
              ) : null}
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={createTask.isPending}>
                {createTask.isPending ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </section>
      </Can>

      <section className="card" aria-label="Organization Tasks">
        <div className="card-header">
          <h2>Tasks ({tasks.length})</h2>
          <div className="task-actions">
            <label htmlFor="status-filter" className="badge badge-muted">
              Filter
            </label>
            <select
              id="status-filter"
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as TaskStatus | 'ALL')}
            >
              <option value="ALL">All statuses</option>
              <option value="TODO">TODO</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="DONE">DONE</option>
            </select>
          </div>
        </div>

        <ProblemBanner error={tasksQuery.error} />

        {tasksQuery.isLoading ? (
          <div className="empty-state">Loading tasks...</div>
        ) : tasks.length === 0 ? (
          <div className="empty-state">No tasks found for this organization yet.</div>
        ) : (
          <div className="task-list">
            {tasks.map((task) => (
              <article key={task.id} className="task-item">
                <div className="task-info">
                  <h3>{task.title}</h3>
                  {task.description ? <p>{task.description}</p> : null}
                  <div className="task-meta">
                    <span className="badge">{task.status}</span>
                    <span className="badge badge-muted">v{task.version}</span>
                    <span>Created {new Date(task.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                <div className="task-actions">
                  <Can permission="tasks:write">
                    <select
                      aria-label={`Change status for ${task.title}`}
                      className="select"
                      value={task.status}
                      disabled={updateTask.isPending}
                      onChange={(event) =>
                        void handleStatusChange(
                          task.id,
                          task.version,
                          event.target.value as TaskStatus,
                        )
                      }
                    >
                      <option value="TODO">TODO</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="DONE">DONE</option>
                    </select>
                  </Can>

                  <Can permission="tasks:delete">
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={deleteTask.isPending}
                      onClick={() => void handleDelete(task.id)}
                    >
                      Delete
                    </button>
                  </Can>
                </div>
              </article>
            ))}
          </div>
        )}

        {tasksQuery.hasNextPage ? (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={tasksQuery.isFetchingNextPage}
              onClick={() => void tasksQuery.fetchNextPage()}
            >
              {tasksQuery.isFetchingNextPage ? 'Loading more...' : 'Load More'}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

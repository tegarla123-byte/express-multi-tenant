import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http/response.js';
import type {
  CreateTaskInput,
  ListTasksQuery,
  UpdateTaskInput,
} from './task.schema.js';
import type { TaskService } from './task.service.js';

export class TaskController {
  constructor(private readonly service: TaskService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as ListTasksQuery;
    const page = await this.service.list(query);
    sendSuccess(res, page.items, 200, {
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    });
  };

  public getById = async (req: Request, res: Response): Promise<void> => {
    const task = await this.service.getById(req.params.taskId ?? '');
    sendSuccess(res, task);
  };

  public create = async (req: Request, res: Response): Promise<void> => {
    const created = await this.service.create(req.body as CreateTaskInput);
    sendSuccess(res, created, 201);
  };

  public update = async (req: Request, res: Response): Promise<void> => {
    const updated = await this.service.update(
      req.params.taskId ?? '',
      req.body as UpdateTaskInput,
    );
    sendSuccess(res, updated);
  };

  public remove = async (req: Request, res: Response): Promise<void> => {
    await this.service.delete(req.params.taskId ?? '');
    res.status(204).send();
  };
}

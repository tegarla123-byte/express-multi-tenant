import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../common/errors/app-error.js';
import { sendSuccess } from '../../common/http/response.js';
import type { OrganizationService } from './org.service.js';

export class OrganizationController {
  constructor(private readonly service: OrganizationService) {}

  public listMine = async (req: Request, res: Response): Promise<void> => {
    const userId = req.header('x-authenticated-user-id');
    if (!userId) {
      throw new UnauthorizedError('Authenticated user is missing.');
    }
    const organizations = await this.service.listUserOrganizations(userId);
    sendSuccess(res, organizations);
  };

  public getCurrent = async (_req: Request, res: Response): Promise<void> => {
    const current = await this.service.getCurrentOrganization();
    sendSuccess(res, current);
  };
}

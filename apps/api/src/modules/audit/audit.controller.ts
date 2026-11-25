import type { Request, Response } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../../common/http/response.js';
import type { AuditService } from '../../infrastructure/audit/audit.service.js';

export const listAuditLogsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  public list = async (req: Request, res: Response): Promise<void> => {
    const query = req.query as unknown as z.infer<typeof listAuditLogsQuerySchema>;
    const logs = await this.auditService.listForCurrentTenant(query.limit);
    sendSuccess(res, logs);
  };
}

import type { Request, Response } from 'express';
import { ServiceUnavailableError } from '../../common/errors/app-error.js';
import { sendSuccess } from '../../common/http/response.js';

export type ReadinessProbe = () => Promise<{ name: string; ok: boolean; detail?: string }>;

export class HealthController {
  constructor(private readonly probes: ReadinessProbe[] = []) {}

  public live = (_req: Request, res: Response): void => {
    sendSuccess(res, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };

  public ready = async (_req: Request, res: Response): Promise<void> => {
    const checks = await Promise.all(
      this.probes.map(async (probe) => {
        try {
          return await probe();
        } catch (err) {
          return {
            name: 'dependency',
            ok: false,
            detail: err instanceof Error ? err.message : 'Unknown probe failure',
          };
        }
      }),
    );

    const allHealthy = checks.every((check) => check.ok);
    if (!allHealthy) {
      throw new ServiceUnavailableError('One or more service dependencies are unhealthy.');
    }

    sendSuccess(res, {
      status: 'ready',
      checks,
      timestamp: new Date().toISOString(),
    });
  };
}

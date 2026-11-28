import { useQuery } from '@tanstack/react-query';
import { useTenant } from '../../app/tenant-provider';
import { apiRequest } from '../../lib/api-client';

export interface AuditRecordDto {
  id: string;
  organizationId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string;
  createdAt: string;
}

export function useAuditLogs(limit = 50) {
  const { userId, activeOrgId, accessToken, hasPermission } = useTenant();

  return useQuery({
    queryKey: ['audit-logs', activeOrgId, limit],
    enabled: Boolean(activeOrgId && accessToken) && hasPermission('audit:read'),
    queryFn: async ({ signal }) => {
      const res = await apiRequest<AuditRecordDto[]>('/api/v1/audit-logs', {
        auth: { userId, orgId: activeOrgId, accessToken },
        query: { limit },
        signal,
      });
      return res.data;
    },
  });
}

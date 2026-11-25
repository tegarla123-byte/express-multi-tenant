import { NotFoundError } from '../../common/errors/app-error.js';
import { getTenantContext } from '../../tenancy/tenant-context.js';
import type {
  OrganizationRecord,
  TenantDirectory,
  UserOrganizationSummary,
} from '../../tenancy/tenant-store.js';

export interface CurrentOrganizationDto {
  organization: OrganizationRecord;
  membership: {
    userId: string;
    role: string;
    permissions: readonly string[];
  };
}

export class OrganizationService {
  constructor(private readonly directory: TenantDirectory) {}

  public async listUserOrganizations(userId: string): Promise<UserOrganizationSummary[]> {
    return this.directory.listUserOrganizations(userId);
  }

  public async getCurrentOrganization(): Promise<CurrentOrganizationDto> {
    const ctx = getTenantContext();
    const organization = await this.directory.findOrganizationById(ctx.tenantId);

    if (!organization) {
      throw new NotFoundError('Current organization was not found.');
    }

    return {
      organization,
      membership: {
        userId: ctx.userId,
        role: ctx.role,
        permissions: ctx.permissions,
      },
    };
  }
}

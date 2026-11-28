import { IamHttpClient } from '@emt/iam-client';
import type { TenantRole } from './permissions.js';
import type {
  MembershipRecord,
  OrganizationRecord,
  TenantDirectory,
  TenantUser,
  UserOrganizationSummary,
} from './tenant-store.js';

export interface RemoteIamDirectoryOptions {
  iamBaseUrl: string;
  appId: string;
  serviceKey?: string;
  cacheTtlMs?: number;
}

/**
 * Model 3 (IdAMAN) TenantDirectory adapter:
 * Delegates user, organization, and 3D `(userId, orgId, appId)` membership lookups
 * to the standalone `apps/iam` HTTP service via `@emt/iam-client`.
 */
export class RemoteIamTenantDirectory implements TenantDirectory {
  private readonly client: IamHttpClient;

  constructor(options: RemoteIamDirectoryOptions) {
    this.client = new IamHttpClient({
      baseUrl: options.iamBaseUrl,
      appId: options.appId,
      serviceKey: options.serviceKey,
      cacheTtlMs: options.cacheTtlMs,
    });
  }

  public clearCache(): void {
    this.client.clearCache();
  }

  public async findUserById(userId: string): Promise<TenantUser | null> {
    return this.client.findUserById(userId);
  }

  public async findOrganizationById(organizationId: string): Promise<OrganizationRecord | null> {
    return this.client.findOrganizationById(organizationId);
  }

  public async findActiveMembership(
    userId: string,
    organizationId: string,
  ): Promise<MembershipRecord | null> {
    const result = await this.client.checkAccess(userId, organizationId);
    if (!result.allowed || !result.membership) {
      return null;
    }

    return {
      id: result.membership.id,
      userId: result.membership.userId,
      organizationId: result.membership.organizationId,
      role: result.membership.role as TenantRole,
      status: result.membership.status,
    };
  }

  public async isActiveMember(userId: string, organizationId: string): Promise<boolean> {
    return this.client.isActiveMember(userId, organizationId);
  }

  public async listUserOrganizations(userId: string): Promise<UserOrganizationSummary[]> {
    const list = await this.client.listUserOrganizations(userId);
    return list.map((item) => ({
      organizationId: item.organizationId,
      name: item.organizationName,
      slug: item.organizationSlug,
      role: item.role as TenantRole,
    }));
  }
}

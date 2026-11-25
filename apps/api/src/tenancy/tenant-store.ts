import type { TenantRole } from './permissions.js';

export type MembershipStatus = 'ACTIVE' | 'INVITED' | 'REVOKED';

export interface TenantUser {
  id: string;
  email: string;
  name: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  slug: string;
  ssoMode: 'PASSWORD_ONLY' | 'SSO_OPTIONAL' | 'SSO_ENFORCED';
  createdAt: string;
}

export interface MembershipRecord {
  id: string;
  userId: string;
  organizationId: string;
  role: TenantRole;
  status: MembershipStatus;
}

export interface UserOrganizationSummary {
  organizationId: string;
  name: string;
  slug: string;
  role: TenantRole;
}

export interface TenantDirectory {
  findUserById(userId: string): Promise<TenantUser | null>;
  findOrganizationById(organizationId: string): Promise<OrganizationRecord | null>;
  findActiveMembership(userId: string, organizationId: string): Promise<MembershipRecord | null>;
  isActiveMember(userId: string, organizationId: string): Promise<boolean>;
  listUserOrganizations(userId: string): Promise<UserOrganizationSummary[]>;
}

const DEFAULT_USERS: TenantUser[] = [
  { id: 'user-alice', email: 'alice@acme.test', name: 'Alice Owner' },
  { id: 'user-bob', email: 'bob@acme.test', name: 'Bob Member' },
  { id: 'user-auditor', email: 'auditor@acme.test', name: 'Alex Auditor' },
  { id: 'user-charlie', email: 'charlie@globex.test', name: 'Charlie Admin' },
];

const DEFAULT_ORGS: OrganizationRecord[] = [
  {
    id: 'org-acme',
    name: 'Acme Corporation',
    slug: 'acme',
    ssoMode: 'SSO_OPTIONAL',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'org-globex',
    name: 'Globex Industries',
    slug: 'globex',
    ssoMode: 'SSO_ENFORCED',
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

const DEFAULT_MEMBERSHIPS: MembershipRecord[] = [
  {
    id: 'mem-1',
    userId: 'user-alice',
    organizationId: 'org-acme',
    role: 'OWNER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-2',
    userId: 'user-alice',
    organizationId: 'org-globex',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-3',
    userId: 'user-bob',
    organizationId: 'org-acme',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-4',
    userId: 'user-auditor',
    organizationId: 'org-acme',
    role: 'AUDITOR',
    status: 'ACTIVE',
  },
  {
    id: 'mem-5',
    userId: 'user-charlie',
    organizationId: 'org-globex',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
];

/**
 * In-memory TenantDirectory used by default for local development and fast tests.
 * Replace with a Prisma-backed implementation when connecting PostgreSQL.
 */
export class InMemoryTenantDirectory implements TenantDirectory {
  private users = new Map<string, TenantUser>();
  private orgs = new Map<string, OrganizationRecord>();
  private memberships: MembershipRecord[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.users = new Map(DEFAULT_USERS.map((u) => [u.id, { ...u }]));
    this.orgs = new Map(DEFAULT_ORGS.map((o) => [o.id, { ...o }]));
    this.memberships = DEFAULT_MEMBERSHIPS.map((m) => ({ ...m }));
  }

  public async findUserById(userId: string): Promise<TenantUser | null> {
    return this.users.get(userId) ?? null;
  }

  public async findOrganizationById(organizationId: string): Promise<OrganizationRecord | null> {
    return this.orgs.get(organizationId) ?? null;
  }

  public async findActiveMembership(
    userId: string,
    organizationId: string,
  ): Promise<MembershipRecord | null> {
    const found = this.memberships.find(
      (m) =>
        m.userId === userId && m.organizationId === organizationId && m.status === 'ACTIVE',
    );
    return found ?? null;
  }

  public async isActiveMember(userId: string, organizationId: string): Promise<boolean> {
    const membership = await this.findActiveMembership(userId, organizationId);
    return membership !== null;
  }

  public async listUserOrganizations(userId: string): Promise<UserOrganizationSummary[]> {
    const active = this.memberships.filter((m) => m.userId === userId && m.status === 'ACTIVE');
    const results: UserOrganizationSummary[] = [];

    for (const membership of active) {
      const org = this.orgs.get(membership.organizationId);
      if (org) {
        results.push({
          organizationId: org.id,
          name: org.name,
          slug: org.slug,
          role: membership.role,
        });
      }
    }

    return results;
  }
}

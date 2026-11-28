import type {
  AccessCheckResponse,
  IamApplicationDto,
  IamAppMembershipSummary,
  IamOrganizationDto,
  IamUserDto,
  MembershipStatus,
} from '@emt/iam-client';

export interface StoredAppMembership {
  id: string;
  userId: string;
  organizationId: string;
  appId: string;
  role: string;
  status: MembershipStatus;
}

const APP_ROLE_PERMISSIONS: Record<string, Record<string, readonly string[]>> = {
  'app-tasks': {
    OWNER: [
      'org:read',
      'org:manage',
      'members:read',
      'members:manage',
      'tasks:read',
      'tasks:write',
      'tasks:delete',
      'forms:read',
      'forms:write',
      'forms:publish',
      'envelopes:read',
      'envelopes:write',
      'audit:read',
    ],
    ADMIN: [
      'org:read',
      'org:manage',
      'members:read',
      'members:manage',
      'tasks:read',
      'tasks:write',
      'tasks:delete',
      'forms:read',
      'forms:write',
      'forms:publish',
      'envelopes:read',
      'envelopes:write',
      'audit:read',
    ],
    MEMBER: [
      'org:read',
      'members:read',
      'tasks:read',
      'tasks:write',
      'forms:read',
      'envelopes:read',
      'envelopes:write',
    ],
    AUDITOR: [
      'org:read',
      'members:read',
      'tasks:read',
      'forms:read',
      'envelopes:read',
      'audit:read',
    ],
  },
  'app-finance': {
    ADMIN: ['org:read', 'invoices:read', 'invoices:write', 'invoices:approve', 'audit:read'],
    AUDITOR: ['org:read', 'invoices:read', 'audit:read'],
  },
};

const DEFAULT_APPLICATIONS: IamApplicationDto[] = [
  {
    id: 'app-tasks',
    name: 'Tasks & Operations Portal',
    slug: 'tasks',
    description: 'Core multi-tenant tasks, forms, document envelopes, and audit application.',
    permissions: APP_ROLE_PERMISSIONS['app-tasks']?.OWNER ?? [],
  },
  {
    id: 'app-finance',
    name: 'Finance & Billing Portal',
    slug: 'finance',
    description: 'Example second consuming application proving 3D (user, org, appId) role isolation.',
    permissions: APP_ROLE_PERMISSIONS['app-finance']?.ADMIN ?? [],
  },
];

const DEFAULT_USERS: IamUserDto[] = [
  { id: 'user-alice', email: 'alice@acme.test', name: 'Alice Owner' },
  { id: 'user-bob', email: 'bob@acme.test', name: 'Bob Member' },
  { id: 'user-auditor', email: 'auditor@acme.test', name: 'Alex Auditor' },
  { id: 'user-charlie', email: 'charlie@globex.test', name: 'Charlie Admin' },
];

const DEFAULT_ORGS: IamOrganizationDto[] = [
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

/**
 * 3D Memberships: (userId, organizationId, appId) -> role
 * Notice Alice is OWNER in (Acme, app-tasks), MEMBER in (Globex, app-tasks),
 * and AUDITOR in (Acme, app-finance).
 */
const DEFAULT_MEMBERSHIPS: StoredAppMembership[] = [
  {
    id: 'mem-1',
    userId: 'user-alice',
    organizationId: 'org-acme',
    appId: 'app-tasks',
    role: 'OWNER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-2',
    userId: 'user-alice',
    organizationId: 'org-globex',
    appId: 'app-tasks',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-3',
    userId: 'user-alice',
    organizationId: 'org-acme',
    appId: 'app-finance',
    role: 'AUDITOR',
    status: 'ACTIVE',
  },
  {
    id: 'mem-4',
    userId: 'user-bob',
    organizationId: 'org-acme',
    appId: 'app-tasks',
    role: 'MEMBER',
    status: 'ACTIVE',
  },
  {
    id: 'mem-5',
    userId: 'user-auditor',
    organizationId: 'org-acme',
    appId: 'app-tasks',
    role: 'AUDITOR',
    status: 'ACTIVE',
  },
  {
    id: 'mem-6',
    userId: 'user-charlie',
    organizationId: 'org-globex',
    appId: 'app-tasks',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
  {
    id: 'mem-7',
    userId: 'user-charlie',
    organizationId: 'org-globex',
    appId: 'app-finance',
    role: 'ADMIN',
    status: 'ACTIVE',
  },
];

export interface IamDirectory {
  listApplications(): Promise<IamApplicationDto[]>;
  findApplicationById(appId: string): Promise<IamApplicationDto | null>;
  findUserById(userId: string): Promise<IamUserDto | null>;
  findOrganizationById(organizationId: string): Promise<IamOrganizationDto | null>;
  listUserOrganizationsForApp(userId: string, appId: string): Promise<IamAppMembershipSummary[]>;
  checkAccess(userId: string, organizationId: string, appId: string): Promise<AccessCheckResponse>;
  revokeMembership(userId: string, organizationId: string, appId: string): Promise<boolean>;
}

export class InMemoryIamDirectory implements IamDirectory {
  private apps = new Map<string, IamApplicationDto>();
  private users = new Map<string, IamUserDto>();
  private orgs = new Map<string, IamOrganizationDto>();
  private memberships: StoredAppMembership[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.apps = new Map(DEFAULT_APPLICATIONS.map((a) => [a.id, { ...a }]));
    this.users = new Map(DEFAULT_USERS.map((u) => [u.id, { ...u }]));
    this.orgs = new Map(DEFAULT_ORGS.map((o) => [o.id, { ...o }]));
    this.memberships = DEFAULT_MEMBERSHIPS.map((m) => ({ ...m }));
  }

  public async listApplications(): Promise<IamApplicationDto[]> {
    return Array.from(this.apps.values());
  }

  public async findApplicationById(appId: string): Promise<IamApplicationDto | null> {
    return this.apps.get(appId) ?? null;
  }

  public async findUserById(userId: string): Promise<IamUserDto | null> {
    return this.users.get(userId) ?? null;
  }

  public async findOrganizationById(organizationId: string): Promise<IamOrganizationDto | null> {
    return this.orgs.get(organizationId) ?? null;
  }

  public async listUserOrganizationsForApp(
    userId: string,
    appId: string,
  ): Promise<IamAppMembershipSummary[]> {
    const active = this.memberships.filter(
      (m) => m.userId === userId && m.appId === appId && m.status === 'ACTIVE',
    );

    const results: IamAppMembershipSummary[] = [];
    for (const membership of active) {
      const org = this.orgs.get(membership.organizationId);
      if (!org) continue;
      results.push({
        organizationId: org.id,
        organizationName: org.name,
        organizationSlug: org.slug,
        appId: membership.appId,
        role: membership.role,
        permissions: this.resolvePermissions(membership.appId, membership.role),
        status: membership.status,
      });
    }
    return results;
  }

  public async checkAccess(
    userId: string,
    organizationId: string,
    appId: string,
  ): Promise<AccessCheckResponse> {
    const user = this.users.get(userId) ?? null;
    const organization = this.orgs.get(organizationId) ?? null;
    const membership =
      this.memberships.find(
        (m) =>
          m.userId === userId &&
          m.organizationId === organizationId &&
          m.appId === appId &&
          m.status === 'ACTIVE',
      ) ?? null;

    if (!user || !organization || !membership) {
      return {
        allowed: false,
        user,
        organization,
        membership: null,
      };
    }

    return {
      allowed: true,
      user,
      organization,
      membership: {
        ...membership,
        permissions: this.resolvePermissions(membership.appId, membership.role),
      },
    };
  }

  public async revokeMembership(
    userId: string,
    organizationId: string,
    appId: string,
  ): Promise<boolean> {
    const target = this.memberships.find(
      (m) => m.userId === userId && m.organizationId === organizationId && m.appId === appId,
    );
    if (!target) {
      return false;
    }
    target.status = 'REVOKED';
    return true;
  }

  private resolvePermissions(appId: string, role: string): readonly string[] {
    return APP_ROLE_PERMISSIONS[appId]?.[role] ?? [];
  }
}

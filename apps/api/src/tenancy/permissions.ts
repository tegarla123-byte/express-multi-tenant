export const TENANT_ROLES = ['OWNER', 'ADMIN', 'MEMBER', 'AUDITOR'] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export const PERMISSIONS = [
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<TenantRole, readonly Permission[]> = {
  OWNER: [...PERMISSIONS],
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
  AUDITOR: ['org:read', 'members:read', 'tasks:read', 'forms:read', 'envelopes:read', 'audit:read'],
};

export function getPermissionsForRole(role: TenantRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: TenantRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

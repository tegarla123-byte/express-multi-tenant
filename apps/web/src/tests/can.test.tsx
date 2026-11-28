import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TenantProvider, type TenantContextValue } from '../app/tenant-provider';
import { Can } from '../components/Can';

function buildTenantContext(permissions: string[]): TenantContextValue {
  return {
    appId: 'app-tasks',
    userId: 'user-bob',
    activeOrgId: 'org-acme',
    accessToken: 'fake-scoped-jwt',
    organizations: [
      {
        organizationId: 'org-acme',
        organizationName: 'Acme',
        organizationSlug: 'acme',
        appId: 'app-tasks',
        role: 'MEMBER',
      },
    ],
    currentOrganization: {
      id: 'org-acme',
      name: 'Acme',
      slug: 'acme',
      ssoMode: 'SSO_OPTIONAL',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    role: 'MEMBER',
    permissions,
    isLoadingContext: false,
    contextError: null,
    hasPermission: (perm) => permissions.includes(perm),
    switchOrganization: vi.fn(),
    switchUser: vi.fn(),
  };
}

describe('<Can /> RBAC UI Guard', () => {
  it('renders children when the active tenant role grants the required permission', () => {
    render(
      <TenantProvider valueOverride={buildTenantContext(['tasks:read', 'tasks:write'])}>
        <Can permission="tasks:write">
          <button type="button">Create Task</button>
        </Can>
      </TenantProvider>,
    );

    expect(screen.getByRole('button', { name: 'Create Task' })).toBeInTheDocument();
  });

  it('hides children and renders fallback when the permission is missing', () => {
    render(
      <TenantProvider valueOverride={buildTenantContext(['tasks:read'])}>
        <Can permission="tasks:delete" fallback={<span>No delete access</span>}>
          <button type="button">Delete Task</button>
        </Can>
      </TenantProvider>,
    );

    expect(screen.queryByRole('button', { name: 'Delete Task' })).not.toBeInTheDocument();
    expect(screen.getByText('No delete access')).toBeInTheDocument();
  });
});

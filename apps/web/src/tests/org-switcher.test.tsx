import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppQueryClient } from '../app/query-client';
import { TenantProvider } from '../app/tenant-provider';
import { OrgSwitcher } from '../components/OrgSwitcher';

describe('OrgSwitcher Client-Side Tenant Cache Isolation (Model 3 IAM Token Exchange)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('clears the entire TanStack Query cache when switching organizations to prevent cross-tenant leaks', async () => {
    const user = userEvent.setup();
    const queryClient = createAppQueryClient();
    const clearSpy = vi.spyOn(queryClient, 'clear');

    // Seed stale cached data from Org A before switching
    queryClient.setQueryData(['tasks', 'org-acme', 'list', 'ALL'], [
      { id: 't-1', title: 'Acme Secret Task' },
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/iam/v1/me/organizations')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                organizationId: 'org-acme',
                organizationName: 'Acme Corporation',
                organizationSlug: 'acme',
                appId: 'app-tasks',
                role: 'OWNER',
              },
              {
                organizationId: 'org-globex',
                organizationName: 'Globex Industries',
                organizationSlug: 'globex',
                appId: 'app-tasks',
                role: 'MEMBER',
              },
            ],
            meta: { requestId: 'req-1' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.includes('/iam/v1/tokens/exchange')) {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: 'rs256-scoped-jwt-token',
              tokenType: 'Bearer',
              expiresInSeconds: 300,
              organization: {
                id: 'org-acme',
                name: 'Acme Corporation',
                slug: 'acme',
                ssoMode: 'SSO_OPTIONAL',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
              membership: {
                userId: 'user-alice',
                appId: 'app-tasks',
                role: 'OWNER',
                permissions: ['org:read', 'tasks:read', 'tasks:write', 'tasks:delete', 'audit:read'],
              },
            },
            meta: { requestId: 'req-2' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ data: [], meta: { requestId: 'req-3' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    render(
      <QueryClientProvider client={queryClient}>
        <TenantProvider initialUserId="user-alice" initialOrgId="org-acme">
          <OrgSwitcher />
        </TenantProvider>
      </QueryClientProvider>,
    );

    const orgSelect = await screen.findByLabelText('Organization');
    await waitFor(() => {
      expect(orgSelect).toHaveValue('org-acme');
    });

    expect(queryClient.getQueryData(['tasks', 'org-acme', 'list', 'ALL'])).toBeDefined();

    // Switch organization to Globex
    await user.selectOptions(orgSelect, 'org-globex');

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['tasks', 'org-acme', 'list', 'ALL'])).toBeUndefined();
  });
});

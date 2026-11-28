import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from '../lib/api-client';

export const WEB_APP_ID = 'app-tasks';

export interface UserOrganizationSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  appId: string;
  role: string;
}

export interface TokenExchangePayload {
  accessToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  organization: {
    id: string;
    name: string;
    slug: string;
    ssoMode: 'PASSWORD_ONLY' | 'SSO_OPTIONAL' | 'SSO_ENFORCED';
    createdAt: string;
  };
  membership: {
    userId: string;
    appId: string;
    role: string;
    permissions: string[];
  };
}

export interface TenantContextValue {
  appId: string;
  userId: string;
  activeOrgId: string | null;
  accessToken: string | null;
  organizations: UserOrganizationSummary[];
  currentOrganization: TokenExchangePayload['organization'] | null;
  role: string | null;
  permissions: readonly string[];
  isLoadingContext: boolean;
  contextError: unknown;
  hasPermission: (permission: string) => boolean;
  switchOrganization: (nextOrgId: string) => void;
  switchUser: (nextUserId: string) => void;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export interface TenantProviderProps {
  children: ReactNode;
  initialUserId?: string;
  initialOrgId?: string | null;
  appId?: string;
  /** Optional static override used by unit tests to inject deterministic tenant state. */
  valueOverride?: TenantContextValue;
}

export function TenantProvider({
  children,
  initialUserId = 'user-alice',
  initialOrgId = null,
  appId = WEB_APP_ID,
  valueOverride,
}: TenantProviderProps) {
  if (valueOverride) {
    return <TenantContext.Provider value={valueOverride}>{children}</TenantContext.Provider>;
  }

  return (
    <LiveTenantProvider initialUserId={initialUserId} initialOrgId={initialOrgId} appId={appId}>
      {children}
    </LiveTenantProvider>
  );
}

function LiveTenantProvider({
  children,
  initialUserId,
  initialOrgId,
  appId,
}: {
  children: ReactNode;
  initialUserId: string;
  initialOrgId: string | null;
  appId: string;
}) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string>(initialUserId);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(initialOrgId);

  // 1. Fetch caller's accessible organizations for this `appId` from standalone `apps/iam`
  const orgsQuery = useQuery({
    queryKey: ['iam', 'me', 'organizations', userId, appId],
    queryFn: async ({ signal }) => {
      const res = await apiRequest<UserOrganizationSummary[]>('/iam/v1/me/organizations', {
        auth: { userId },
        query: { appId },
        signal,
      });
      return res.data;
    },
  });

  const organizations = useMemo(() => orgsQuery.data ?? [], [orgsQuery.data]);

  useEffect(() => {
    if (organizations.length === 0) {
      return;
    }
    const stillValid = activeOrgId
      ? organizations.some((org) => org.organizationId === activeOrgId)
      : false;
    if (!stillValid) {
      setActiveOrgId(organizations[0]?.organizationId ?? null);
    }
  }, [activeOrgId, organizations]);

  // 2. Exchange `(userId, activeOrgId, appId)` with `apps/iam` for a short-lived RS256 Scoped JWT
  //    Sent as `Authorization: Bearer <accessToken>` to `apps/api` (verified offline via JWKS!)
  const tokenQuery = useQuery({
    queryKey: ['iam', 'token-exchange', userId, activeOrgId, appId],
    enabled: Boolean(activeOrgId),
    staleTime: 60_000,
    refetchInterval: 120_000,
    queryFn: async ({ signal }) => {
      const res = await apiRequest<TokenExchangePayload>('/iam/v1/tokens/exchange', {
        method: 'POST',
        auth: { userId },
        body: {
          organizationId: activeOrgId,
          appId,
        },
        signal,
      });
      return res.data;
    },
  });

  /**
   * CRITICAL CLIENT-SIDE TENANT SAFETY:
   * Flushing the entire TanStack Query cache on tenant switch guarantees cached
   * responses (and tokens) from Org A can NEVER flash on screen in Org B.
   */
  const switchOrganization = useCallback(
    (nextOrgId: string) => {
      if (nextOrgId === activeOrgId) {
        return;
      }
      queryClient.clear();
      setActiveOrgId(nextOrgId);
    },
    [activeOrgId, queryClient],
  );

  const switchUser = useCallback(
    (nextUserId: string) => {
      if (nextUserId === userId) {
        return;
      }
      queryClient.clear();
      setActiveOrgId(null);
      setUserId(nextUserId);
    },
    [queryClient, userId],
  );

  const permissions = useMemo(
    () => tokenQuery.data?.membership.permissions ?? [],
    [tokenQuery.data?.membership.permissions],
  );

  const hasPermission = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions],
  );

  const value = useMemo<TenantContextValue>(
    () => ({
      appId,
      userId,
      activeOrgId,
      accessToken: tokenQuery.data?.accessToken ?? null,
      organizations,
      currentOrganization: tokenQuery.data?.organization ?? null,
      role: tokenQuery.data?.membership.role ?? null,
      permissions,
      isLoadingContext: orgsQuery.isLoading || (Boolean(activeOrgId) && tokenQuery.isLoading),
      contextError: orgsQuery.error ?? tokenQuery.error ?? null,
      hasPermission,
      switchOrganization,
      switchUser,
    }),
    [
      appId,
      userId,
      activeOrgId,
      tokenQuery.data,
      tokenQuery.isLoading,
      tokenQuery.error,
      organizations,
      orgsQuery.isLoading,
      orgsQuery.error,
      permissions,
      hasPermission,
      switchOrganization,
      switchUser,
    ],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) {
    throw new Error('useTenant must be used inside a <TenantProvider>.');
  }
  return ctx;
}

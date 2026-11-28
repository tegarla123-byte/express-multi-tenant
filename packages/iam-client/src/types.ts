export type SsoMode = 'PASSWORD_ONLY' | 'SSO_OPTIONAL' | 'SSO_ENFORCED';
export type MembershipStatus = 'ACTIVE' | 'INVITED' | 'REVOKED';

export interface IamApplicationDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  permissions: readonly string[];
}

export interface IamOrganizationDto {
  id: string;
  name: string;
  slug: string;
  ssoMode: SsoMode;
  createdAt: string;
}

export interface IamUserDto {
  id: string;
  email: string;
  name: string;
}

export interface IamAppMembershipSummary {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  appId: string;
  role: string;
  permissions: readonly string[];
  status: MembershipStatus;
}

/**
 * Claims embedded inside a short-lived RS256 Scoped Access Token issued by `apps/iam`.
 * Consuming backend services (e.g. `apps/api`, future `apps/finance`, or external repos)
 * verify this token locally against `apps/iam`'s `/.well-known/jwks.json` without a network
 * round-trip on every request.
 */
export interface ScopedIamTokenClaims {
  sub: string;
  email: string;
  orgId: string;
  appId: string;
  role: string;
  permissions: readonly string[];
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export interface TokenExchangeResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  organization: IamOrganizationDto;
  membership: {
    userId: string;
    appId: string;
    role: string;
    permissions: readonly string[];
  };
}

export interface AccessCheckResponse {
  allowed: boolean;
  user: IamUserDto | null;
  organization: IamOrganizationDto | null;
  membership: {
    id: string;
    userId: string;
    organizationId: string;
    appId: string;
    role: string;
    permissions: readonly string[];
    status: MembershipStatus;
  } | null;
}

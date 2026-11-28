import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { ScopedIamTokenClaims } from './types.js';

export interface IamTokenVerifierOptions {
  /** Base URL of apps/iam, e.g. http://localhost:3001 */
  iamBaseUrl: string;
  /** Expected issuer claim (`iss`), e.g. https://iam.local */
  issuer: string;
  /** Expected application ID (`aud` and `appId`), e.g. `app-tasks` */
  expectedAppId: string;
}

export interface IamTokenVerifier {
  verifyScopedToken(token: string): Promise<ScopedIamTokenClaims>;
}

/**
 * Verifies RS256 Tenant+App Scoped JWTs issued by `apps/iam` locally using JWKS.
 * Critically validates BOTH `aud === expectedAppId` and `appId === expectedAppId`
 * so a token issued for `app-finance` can NEVER be replayed against `app-tasks`.
 */
export function createIamTokenVerifier(options: IamTokenVerifierOptions): IamTokenVerifier {
  const jwksUrl = new URL('/.well-known/jwks.json', options.iamBaseUrl);
  const jwks = createRemoteJWKSet(jwksUrl);

  return {
    async verifyScopedToken(token: string): Promise<ScopedIamTokenClaims> {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: options.issuer,
        audience: options.expectedAppId,
        algorithms: ['RS256'],
      });

      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const email = typeof payload.email === 'string' ? payload.email : '';
      const orgId = typeof payload.orgId === 'string' ? payload.orgId : '';
      const appId = typeof payload.appId === 'string' ? payload.appId : '';
      const role = typeof payload.role === 'string' ? payload.role : '';
      const permissions = Array.isArray(payload.permissions)
        ? payload.permissions.filter((p): p is string => typeof p === 'string')
        : [];

      if (!sub || !orgId || !role || appId !== options.expectedAppId) {
        throw new Error('Scoped IAM token is missing required claims or targets a different appId.');
      }

      return {
        sub,
        email,
        orgId,
        appId,
        role,
        permissions,
        iss: typeof payload.iss === 'string' ? payload.iss : options.issuer,
        aud: options.expectedAppId,
        iat: payload.iat ?? 0,
        exp: payload.exp ?? 0,
      };
    },
  };
}

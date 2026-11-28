import crypto from 'node:crypto';
import { exportJWK, generateKeyPair, SignJWT, type JWK, type CryptoKey } from 'jose';

export interface SignScopedTokenInput {
  userId: string;
  email: string;
  organizationId: string;
  appId: string;
  role: string;
  permissions: readonly string[];
  issuer: string;
  ttlSeconds: number;
}

export interface SigningKeyPair {
  kid: string;
  privateKey: CryptoKey;
  publicJwk: JWK;
}

/**
 * Manages RS256 asymmetric signing keys for `apps/iam`.
 * Public keys are published at `GET /.well-known/jwks.json` so any business app
 * (in this monorepo OR in external repositories) can verify Tenant+App Scoped JWTs
 * locally with zero network round-trips on the hot path.
 */
export class IamKeyManager {
  private keyPromise: Promise<SigningKeyPair> | null = null;

  private getOrCreateKey(): Promise<SigningKeyPair> {
    if (!this.keyPromise) {
      this.keyPromise = (async () => {
        const kid = `iam-${crypto.randomUUID().slice(0, 8)}`;
        const { publicKey, privateKey } = await generateKeyPair('RS256');
        const publicJwk = await exportJWK(publicKey);
        publicJwk.kid = kid;
        publicJwk.alg = 'RS256';
        publicJwk.use = 'sig';

        return { kid, privateKey, publicJwk };
      })();
    }
    return this.keyPromise;
  }

  public async getJwks(): Promise<{ keys: JWK[] }> {
    const key = await this.getOrCreateKey();
    return { keys: [key.publicJwk] };
  }

  public async signScopedToken(input: SignScopedTokenInput): Promise<string> {
    const key = await this.getOrCreateKey();

    return new SignJWT({
      email: input.email,
      orgId: input.organizationId,
      appId: input.appId,
      role: input.role,
      permissions: [...input.permissions],
    })
      .setProtectedHeader({ alg: 'RS256', kid: key.kid, typ: 'JWT' })
      .setSubject(input.userId)
      .setIssuer(input.issuer)
      .setAudience(input.appId)
      .setIssuedAt()
      .setExpirationTime(`${input.ttlSeconds}s`)
      .sign(key.privateKey);
  }
}

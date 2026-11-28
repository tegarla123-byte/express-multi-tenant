import type {
  AccessCheckResponse,
  IamAppMembershipSummary,
  IamOrganizationDto,
  IamUserDto,
  TokenExchangeResponse,
} from './types.js';

export interface IamHttpClientOptions {
  /** Base URL of apps/iam, e.g. http://localhost:3001 */
  baseUrl: string;
  /** Registered Application ID of the calling service, e.g. `app-tasks` */
  appId: string;
  /** Optional internal service API key passed in `X-Iam-Service-Key` */
  serviceKey?: string;
  /** Request timeout in ms (default 3000ms) */
  timeoutMs?: number;
  /** Short-TTL cache duration in ms for membership checks (default 15_000ms; 0 disables) */
  cacheTtlMs?: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

interface ApiEnvelope<T> {
  data: T;
}

/**
 * HTTP client used by business apps (`apps/api`, future `apps/finance`, or external repos)
 * to talk to the standalone `apps/iam` service with timeouts and short-TTL caching.
 */
export class IamHttpClient {
  private readonly baseUrl: string;
  private readonly appId: string;
  private readonly serviceKey?: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly cache = new Map<string, CacheEntry<unknown>>();

  constructor(options: IamHttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.appId = options.appId;
    this.serviceKey = options.serviceKey;
    this.timeoutMs = options.timeoutMs ?? 3000;
    this.cacheTtlMs = options.cacheTtlMs ?? 15_000;
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public async checkAccess(userId: string, organizationId: string): Promise<AccessCheckResponse> {
    const cacheKey = `access:${this.appId}:${userId}:${organizationId}`;
    const cached = this.getCached<AccessCheckResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const params = new URLSearchParams({
      userId,
      organizationId,
      appId: this.appId,
    });

    const data = await this.request<AccessCheckResponse>(`/iam/v1/access/check?${params.toString()}`);
    this.setCached(cacheKey, data);
    return data;
  }

  public async isActiveMember(userId: string, organizationId: string): Promise<boolean> {
    const result = await this.checkAccess(userId, organizationId);
    return result.allowed;
  }

  public async findUserById(userId: string): Promise<IamUserDto | null> {
    const cacheKey = `user:${userId}`;
    const cached = this.getCached<IamUserDto | null>(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const data = await this.request<IamUserDto>(`/iam/v1/users/${encodeURIComponent(userId)}`);
      this.setCached(cacheKey, data);
      return data;
    } catch (err) {
      if (err instanceof IamClientHttpError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  public async findOrganizationById(organizationId: string): Promise<IamOrganizationDto | null> {
    const cacheKey = `org:${organizationId}`;
    const cached = this.getCached<IamOrganizationDto | null>(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const data = await this.request<IamOrganizationDto>(
        `/iam/v1/organizations/${encodeURIComponent(organizationId)}`,
      );
      this.setCached(cacheKey, data);
      return data;
    } catch (err) {
      if (err instanceof IamClientHttpError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  public async listUserOrganizations(userId: string): Promise<IamAppMembershipSummary[]> {
    const params = new URLSearchParams({ appId: this.appId });
    return this.request<IamAppMembershipSummary[]>(
      `/iam/v1/me/organizations?${params.toString()}`,
      {
        headers: {
          'X-User-Id': userId,
        },
      },
    );
  }

  public async exchangeScopedToken(
    userId: string,
    organizationId: string,
  ): Promise<TokenExchangeResponse> {
    return this.request<TokenExchangeResponse>('/iam/v1/tokens/exchange', {
      method: 'POST',
      headers: {
        'X-User-Id': userId,
      },
      body: {
        organizationId,
        appId: this.appId,
      },
    });
  }

  private getCached<T>(key: string): T | undefined {
    if (this.cacheTtlMs <= 0) {
      return undefined;
    }
    const entry = this.cache.get(key);
    if (!entry) {
      return undefined;
    }
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  private setCached<T>(key: string, value: T): void {
    if (this.cacheTtlMs <= 0) {
      return;
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.cacheTtlMs,
    });
  }

  private async request<T>(
    path: string,
    options?: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: unknown;
    },
  ): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...(this.serviceKey ? { 'X-Iam-Service-Key': this.serviceKey } : {}),
        ...(options?.headers ?? {}),
      };

      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json';
      }

      const response = await fetch(`${this.baseUrl}${path}`, {
        method: options?.method ?? 'GET',
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => null)) as
        | ApiEnvelope<T>
        | { detail?: string; title?: string }
        | null;

      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'detail' in payload && payload.detail
            ? payload.detail
            : `IAM request failed with status ${response.status}`;
        throw new IamClientHttpError(response.status, message);
      }

      if (!payload || typeof payload !== 'object' || !('data' in payload)) {
        throw new IamClientHttpError(502, 'Invalid response envelope from IAM service.');
      }

      return payload.data;
    } finally {
      clearTimeout(timer);
    }
  }
}

export class IamClientHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'IamClientHttpError';
  }
}

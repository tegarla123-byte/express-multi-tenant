import { ApiError, type ProblemDetails } from './problem-details';

export interface ApiSuccessMeta {
  requestId: string;
  nextCursor?: string | null;
  hasMore?: boolean;
}

export interface ApiSuccessResponse<T> {
  data: T;
  meta: ApiSuccessMeta;
}

export interface RequestAuthContext {
  userId?: string;
  orgId?: string | null;
  /** Short-lived RS256 Scoped JWT issued by `apps/iam` for `(userId, orgId, appId)`. */
  accessToken?: string | null;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  auth: RequestAuthContext;
  signal?: AbortSignal;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

function buildUrl(
  path: string,
  query?: Record<string, string | number | undefined | null>,
): string {
  const base = `${API_BASE_URL}${path}`;
  if (!query) {
    return base;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions,
): Promise<ApiSuccessResponse<T>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.auth.accessToken) {
    headers.Authorization = `Bearer ${options.auth.accessToken}`;
  } else if (options.auth.userId) {
    headers['X-User-Id'] = options.auth.userId;
  }

  if (options.auth.orgId) {
    headers['X-Org-Id'] = options.auth.orgId;
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(buildUrl(path, options.query), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (response.status === 204) {
    return {
      data: undefined as T,
      meta: {
        requestId: response.headers.get('x-request-id') ?? 'unknown',
      },
    };
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson =
    contentType.includes('application/json') ||
    contentType.includes('application/problem+json');
  const payload: unknown = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    if (payload && typeof payload === 'object' && 'status' in payload && 'title' in payload) {
      throw new ApiError(payload as ProblemDetails);
    }

    throw new ApiError({
      type: 'about:blank',
      title: response.statusText || 'Request Failed',
      status: response.status,
      detail: typeof payload === 'string' && payload ? payload : 'Unexpected API error.',
      code: 'HTTP_ERROR',
      instance: path,
      requestId: response.headers.get('x-request-id') ?? 'unknown',
    });
  }

  return payload as ApiSuccessResponse<T>;
}

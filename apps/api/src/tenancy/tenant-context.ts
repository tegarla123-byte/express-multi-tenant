import { AsyncLocalStorage } from 'node:async_hooks';
import { UnauthorizedError } from '../common/errors/app-error.js';
import type { Permission, TenantRole } from './permissions.js';

export interface TenantContext {
  tenantId: string;
  userId: string;
  userEmail: string;
  role: TenantRole;
  permissions: readonly Permission[];
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function runWithTenantContext<T>(context: TenantContext, callback: () => T): T {
  return tenantStorage.run(context, callback);
}

export function getOptionalTenantContext(): TenantContext | undefined {
  return tenantStorage.getStore();
}

/**
 * Returns the verified tenant context for the current async execution chain.
 * Throws 401 if invoked outside of an authenticated tenant-scoped request or job.
 */
export function getTenantContext(): TenantContext {
  const ctx = tenantStorage.getStore();
  if (!ctx) {
    throw new UnauthorizedError('Tenant context is not initialized for this request.');
  }
  return ctx;
}

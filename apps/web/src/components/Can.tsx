import type { ReactNode } from 'react';
import { useTenant } from '../app/tenant-provider';

export interface CanProps {
  permission: string;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * RBAC UI helper for hiding controls the active tenant role cannot invoke.
 * IMPORTANT: Hiding UI elements is UX only — the Express API always enforces RBAC.
 */
export function Can({ permission, children, fallback = null }: CanProps) {
  const { hasPermission } = useTenant();
  return hasPermission(permission) ? <>{children}</> : <>{fallback}</>;
}

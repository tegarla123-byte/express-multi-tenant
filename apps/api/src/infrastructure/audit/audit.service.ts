import crypto from 'node:crypto';
import { getTenantContext } from '../../tenancy/tenant-context.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'secret',
  'apikey',
  'authorization',
  'privatekey',
  'clientsecret',
]);

export function redactSensitiveFields<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveFields(item)) as T;
  }

  const output: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      output[key] = '[REDACTED]';
    } else {
      output[key] = redactSensitiveFields(val);
    }
  }
  return output as T;
}

export interface AuditRecord {
  id: string;
  organizationId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string;
  createdAt: string;
}

export interface RecordAuditInput {
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export interface AuditRepository {
  append(record: AuditRecord): Promise<void>;
  listByTenant(organizationId: string, limit?: number): Promise<AuditRecord[]>;
}

/**
 * Append-only audit repository.
 * Note: Intentionally exposes NO update or delete methods.
 */
export class InMemoryAuditRepository implements AuditRepository {
  private records: AuditRecord[] = [];

  public reset(): void {
    this.records = [];
  }

  public async append(record: AuditRecord): Promise<void> {
    this.records.push(Object.freeze({ ...record }));
  }

  public async listByTenant(organizationId: string, limit = 50): Promise<AuditRecord[]> {
    return this.records
      .filter((record) => record.organizationId === organizationId)
      .slice(-limit)
      .reverse();
  }
}

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  /**
   * Records an immutable audit entry using the active AsyncLocalStorage TenantContext.
   * When backed by PostgreSQL/Prisma, pass the active `tx` client so the audit log
   * commits atomically in the same transaction as the domain mutation.
   */
  public async record(input: RecordAuditInput): Promise<AuditRecord> {
    const ctx = getTenantContext();

    const entry: AuditRecord = {
      id: crypto.randomUUID(),
      organizationId: ctx.tenantId,
      actorId: ctx.userId,
      actorEmail: ctx.userEmail,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      beforeState: input.beforeState ? redactSensitiveFields(input.beforeState) : null,
      afterState: input.afterState ? redactSensitiveFields(input.afterState) : null,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      requestId: ctx.requestId,
      createdAt: new Date().toISOString(),
    };

    await this.repository.append(entry);
    return entry;
  }

  public async listForCurrentTenant(limit = 50): Promise<AuditRecord[]> {
    const ctx = getTenantContext();
    return this.repository.listByTenant(ctx.tenantId, limit);
  }
}

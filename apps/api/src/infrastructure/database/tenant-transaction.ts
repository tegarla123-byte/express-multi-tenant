import { getTenantContext } from '../../tenancy/tenant-context.js';

/**
 * Minimal structural interface satisfied by PrismaClient's `$transaction` + `$executeRaw`.
 * Kept decoupled so the application compiles and runs tests without requiring a live
 * Prisma generated client until PostgreSQL is provisioned.
 */
export interface RlsTransactionClient {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
}

export interface RlsDatabaseClient<TTx extends RlsTransactionClient = RlsTransactionClient> {
  $transaction<T>(fn: (tx: TTx) => Promise<T>): Promise<T>;
}

/**
 * Defense-in-Depth Layer 3 (PostgreSQL Row-Level Security):
 * Runs a unit of work inside a PostgreSQL transaction where `app.current_tenant_id`
 * is scoped strictly via `set_config(..., true)` (transaction-LOCAL).
 *
 * CRITICAL: Never use session-level `SET app.current_tenant_id` without `LOCAL`
 * when using connection pooling, or tenant state can bleed into subsequent requests.
 */
export async function withTenantTransaction<TTx extends RlsTransactionClient, TResult>(
  db: RlsDatabaseClient<TTx>,
  work: (tx: TTx, tenantId: string) => Promise<TResult>,
  explicitTenantId?: string,
): Promise<TResult> {
  const tenantId = explicitTenantId ?? getTenantContext().tenantId;

  return db.$transaction(async (tx) => {
    // Third argument `true` makes the GUC setting LOCAL to the current transaction.
    await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
    return work(tx, tenantId);
  });
}

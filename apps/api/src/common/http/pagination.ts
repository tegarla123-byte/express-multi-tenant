import { z } from 'zod';
import { BadRequestError } from '../errors/app-error.js';

export const cursorPaginationQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CursorPaginationQuery = z.infer<typeof cursorPaginationQuerySchema>;

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CursorPayload {
  id: string;
  createdAt: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): CursorPayload {
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(raw);
    const schema = z.object({
      id: z.string().min(1),
      createdAt: z.string().min(1),
    });
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      throw new BadRequestError('Invalid pagination cursor.');
    }
    return validated.data;
  } catch (err) {
    if (err instanceof BadRequestError) {
      throw err;
    }
    throw new BadRequestError('Invalid pagination cursor.');
  }
}

/**
 * Given `limit + 1` records fetched in descending `(createdAt, id)` order,
 * returns a stable cursor-paginated slice.
 */
export function buildCursorPage<T extends { id: string; createdAt: string }>(
  records: T[],
  limit: number,
): CursorPage<T> {
  const hasMore = records.length > limit;
  const items = hasMore ? records.slice(0, limit) : records;
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastItem
      ? encodeCursor({ id: lastItem.id, createdAt: lastItem.createdAt })
      : null;

  return {
    items,
    nextCursor,
    hasMore,
  };
}

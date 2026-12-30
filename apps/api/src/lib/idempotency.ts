import crypto from 'node:crypto';
import { uuidSchema } from '@ims/shared';
import type { DbClient } from '../db/client.js';
import { AppError } from './errors.js';

export interface IdempotencyContext {
  userId: number;
  key: string;
  endpoint: string;
  requestHash: string;
}

export interface IdempotencyResult<T> {
  replayed: boolean;
  statusCode: number;
  body: T;
}

export function parseIdempotencyKey(rawHeader: string | string[] | undefined): string {
  const value = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  const parsed = uuidSchema.safeParse(value?.trim());
  if (!parsed.success) {
    throw new AppError(
      400,
      'IDEMPOTENCY_KEY_REQUIRED',
      'A valid UUID Idempotency-Key header is required.',
    );
  }
  return parsed.data;
}

export function hashRequestPayload(parts: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export async function claimIdempotencyKey<T>(
  tx: DbClient,
  ctx: IdempotencyContext,
): Promise<{ claimed: true } | { claimed: false; replay: IdempotencyResult<T> }> {
  const inserted = await tx
    .insertInto('idempotency_keys')
    .values({
      user_id: ctx.userId,
      key: ctx.key,
      endpoint: ctx.endpoint,
      request_hash: ctx.requestHash,
      status_code: null,
      response: null,
    })
    .onConflict((oc) => oc.columns(['user_id', 'key']).doNothing())
    .returning('key')
    .executeTakeFirst();

  if (inserted) {
    return { claimed: true };
  }

  const existing = await tx
    .selectFrom('idempotency_keys')
    .select(['endpoint', 'request_hash', 'status_code', 'response'])
    .where('user_id', '=', String(ctx.userId))
    .where('key', '=', ctx.key)
    .executeTakeFirst();

  if (!existing) {
    throw new AppError(
      409,
      'CONFLICT',
      'A request with this Idempotency-Key is currently being processed. Please retry.',
    );
  }

  if (existing.endpoint !== ctx.endpoint || existing.request_hash !== ctx.requestHash) {
    throw new AppError(
      409,
      'IDEMPOTENCY_KEY_REUSED',
      'This Idempotency-Key was already used with a different request payload.',
    );
  }

  if (existing.status_code === null || existing.response === null) {
    throw new AppError(
      409,
      'CONFLICT',
      'A request with this Idempotency-Key is already in progress.',
    );
  }

  return {
    claimed: false,
    replay: {
      replayed: true,
      statusCode: existing.status_code,
      body: existing.response as T,
    },
  };
}

export async function completeIdempotencyKey(
  tx: DbClient,
  ctx: Pick<IdempotencyContext, 'userId' | 'key'>,
  statusCode: number,
  body: unknown,
): Promise<void> {
  await tx
    .updateTable('idempotency_keys')
    .set({
      status_code: statusCode,
      response: JSON.stringify(body),
    })
    .where('user_id', '=', String(ctx.userId))
    .where('key', '=', ctx.key)
    .execute();
}

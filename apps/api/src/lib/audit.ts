import type { DbClient } from '../db/client.js';

export interface AuditEntry {
  actorId: number | null;
  action: string;
  entityType: string;
  entityId: string | number;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  requestId?: string | null;
}

function normalizeIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const trimmed = ip.trim();
  if (trimmed.length === 0 || trimmed.length > 45) return null;
  // Strip IPv6 zone ids if present
  const clean = trimmed.split('%')[0] ?? '';
  if (!/^[0-9a-fA-F:.]+$/.test(clean)) return null;
  return clean;
}

export async function writeAuditLog(db: DbClient, entry: AuditEntry): Promise<void> {
  await db
    .insertInto('audit_logs')
    .values({
      actor_id: entry.actorId,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: String(entry.entityId),
      before: entry.before === undefined ? null : JSON.stringify(entry.before),
      after: entry.after === undefined ? null : JSON.stringify(entry.after),
      ip: normalizeIp(entry.ip),
      request_id: entry.requestId ?? null,
    })
    .execute();
}

import type { NotificationDto, NotificationsQuery } from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { toNum, toOffset } from '../../lib/pagination.js';

export class NotificationsRepository {
  async listForUser(
    db: DbClient,
    userId: number,
    query: NotificationsQuery,
  ): Promise<{ items: NotificationDto[]; total: number; unreadCount: number }> {
    let base = db.selectFrom('notifications').where('user_id', '=', String(userId));
    if (query.unread === true) {
      base = base.where('read_at', 'is', null);
    } else if (query.unread === false) {
      base = base.where('read_at', 'is not', null);
    }

    const [rows, totalRow, unreadRow] = await Promise.all([
      base
        .select(['id', 'request_id', 'type', 'message', 'read_at', 'created_at'])
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
      db
        .selectFrom('notifications')
        .select((eb) => eb.fn.countAll<string>().as('unread_count'))
        .where('user_id', '=', String(userId))
        .where('read_at', 'is', null)
        .executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((row) => ({
        id: toNum(row.id),
        requestId: row.request_id === null ? null : toNum(row.request_id),
        type: row.type,
        message: row.message,
        readAt: row.read_at ? row.read_at.toISOString() : null,
        createdAt: row.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
      unreadCount: toNum(unreadRow.unread_count),
    };
  }

  async markRead(db: DbClient, userId: number, notificationId: number): Promise<boolean> {
    const updated = await db
      .updateTable('notifications')
      .set({ read_at: new Date() })
      .where('id', '=', String(notificationId))
      .where('user_id', '=', String(userId))
      .returning('id')
      .executeTakeFirst();
    return Boolean(updated);
  }

  async markAllRead(db: DbClient, userId: number): Promise<void> {
    await db
      .updateTable('notifications')
      .set({ read_at: new Date() })
      .where('user_id', '=', String(userId))
      .where('read_at', 'is', null)
      .execute();
  }

  async createMany(
    db: DbClient,
    entries: Array<{ userId: number; requestId: number | null; type: string; message: string }>,
  ): Promise<void> {
    if (entries.length === 0) return;
    await db
      .insertInto('notifications')
      .values(
        entries.map((entry) => ({
          user_id: entry.userId,
          request_id: entry.requestId,
          type: entry.type,
          message: entry.message,
          read_at: null,
        })),
      )
      .execute();
  }
}

import type { Kysely } from 'kysely';
import type { NotificationsListResponseDto, NotificationsQuery } from '@ims/shared';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import type { NotificationsRepository } from './notifications.repository.js';

export class NotificationsService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: NotificationsRepository,
  ) {}

  async list(userId: number, query: NotificationsQuery): Promise<NotificationsListResponseDto> {
    const result = await this.repo.listForUser(this.db, userId, query);
    return {
      data: result.items,
      page: query.page,
      pageSize: query.pageSize,
      total: result.total,
      unreadCount: result.unreadCount,
    };
  }

  async markRead(userId: number, notificationId: number): Promise<void> {
    const updated = await this.repo.markRead(this.db, userId, notificationId);
    if (!updated) {
      throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
    }
  }

  async markAllRead(userId: number): Promise<void> {
    await this.repo.markAllRead(this.db, userId);
  }
}

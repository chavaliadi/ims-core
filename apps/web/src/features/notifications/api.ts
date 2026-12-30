import type { NotificationsListResponseDto } from '@ims/shared';
import { apiRequest, buildQueryString } from '../../lib/apiClient';

export interface ListNotificationsParams {
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

export function fetchNotifications(
  params: ListNotificationsParams = {},
): Promise<NotificationsListResponseDto> {
  const qs = buildQueryString({
    unread: params.unread,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 20,
  });
  return apiRequest<NotificationsListResponseDto>(`/notifications${qs}`);
}

export function markNotificationRead(id: number): Promise<void> {
  return apiRequest<void>(`/notifications/${id}/read`, { method: 'POST' });
}

export function markAllNotificationsRead(): Promise<void> {
  return apiRequest<void>('/notifications/read-all', { method: 'POST' });
}

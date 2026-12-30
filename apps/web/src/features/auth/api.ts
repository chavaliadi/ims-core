import type { CurrentUser, DevLoginBody } from '@ims/shared';
import { apiRequest } from '../../lib/apiClient';

export function fetchCurrentUser(): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/auth/me', { skipUnauthorizedRedirect: true });
}

export function devLogin(body: DevLoginBody): Promise<CurrentUser> {
  return apiRequest<CurrentUser>('/auth/dev-login', {
    method: 'POST',
    body,
    skipUnauthorizedRedirect: true,
  });
}

export function logout(): Promise<void> {
  return apiRequest<void>('/auth/logout', { method: 'POST' });
}

import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { useUnreadNotificationCount } from '../hooks';

export function NotificationBell() {
  const { data: unreadCount, isError, refetch } = useUnreadNotificationCount(true);

  return (
    <>
      <Link
        to="/notifications"
        className="bell-link"
        aria-label={
          isError
            ? 'Notifications (unread count unavailable)'
            : unreadCount && unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : 'Notifications'
        }
        title="Notifications"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {!isError && unreadCount && unreadCount > 0 ? (
          <span className="bell-badge tabular">{unreadCount > 99 ? '99+' : unreadCount}</span>
        ) : null}
      </Link>
      {isError ? (
        <span className="form-error" role="alert">
          Unread count unavailable.{' '}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void refetch()}
            aria-label="Retry unread count"
          >
            Retry
          </Button>
        </span>
      ) : null}
    </>
  );
}

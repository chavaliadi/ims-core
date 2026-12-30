import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { formatDateTimeIST } from '../../../lib/format';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../hooks';

export function NotificationsPage() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const query = useNotifications({ unread: unreadOnly ? true : undefined, page, pageSize: 20 });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Notifications</h1>
          <p className="page-subtitle">
            {query.data ? `${query.data.unreadCount} unread` : 'Workflow alerts and updates'}
          </p>
        </div>
        <div className="row-actions">
          <Button
            variant={unreadOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              setUnreadOnly((prev) => !prev);
              setPage(1);
            }}
          >
            {unreadOnly ? 'Showing Unread' : 'Unread Only'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={markAll.isPending || !query.data || query.data.unreadCount === 0}
            onClick={() => void markAll.mutateAsync()}
          >
            Mark All Read
          </Button>
        </div>
      </div>

      <section className="card">
        {query.isLoading ? (
          <Spinner label="Loading notifications..." />
        ) : query.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load notifications.</div>
          </div>
        ) : !query.data || query.data.data.length === 0 ? (
          <EmptyState
            title="No notifications"
            description={
              unreadOnly ? 'You have no unread notifications.' : 'Workflow updates will appear here.'
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Message</th>
                    <th scope="col">Time (IST)</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.data.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div>{item.message}</div>
                        {item.requestId ? (
                          <Link to={`/requests/${item.requestId}`}>Open request #{item.requestId}</Link>
                        ) : null}
                      </td>
                      <td className="tabular">{formatDateTimeIST(item.createdAt)}</td>
                      <td>
                        <span className={`badge ${item.readAt ? 'badge-neutral' : 'badge-info'}`}>
                          {item.readAt ? 'Read' : 'Unread'}
                        </span>
                      </td>
                      <td>
                        {!item.readAt ? (
                          <Button
                            size="sm"
                            disabled={markRead.isPending}
                            onClick={() => void markRead.mutateAsync(item.id)}
                          >
                            Mark read
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </div>
  );
}

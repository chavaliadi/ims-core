import { useState } from 'react';
import { Link } from 'react-router';
import type { RequestBox, RequestStatus, RequestType } from '@ims/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar } from '../../../components/ui/FilterBar';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatDateTimeIST } from '../../../lib/format';
import { useRequests } from '../hooks';

export function InboxPage({ mode }: { mode: RequestBox }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<RequestStatus | undefined>(undefined);
  const [type, setType] = useState<RequestType | undefined>(undefined);

  const query = useRequests({ box: mode, status, type, page, pageSize: 20 });

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>{mode === 'inbox' ? 'Approval Inbox' : 'My Requests'}</h1>
          <p className="page-subtitle">
            {mode === 'inbox'
              ? 'Requests awaiting your approval for your mapped department or division'
              : 'Documents and requests you have submitted for approval'}
          </p>
        </div>
      </div>

      <section className="card">
        <FilterBar
          right={
            <div className="filter-group">
              <select
                className="form-select"
                style={{ width: '160px' }}
                aria-label="Filter by request type"
                value={type ?? ''}
                onChange={(e) => {
                  setType((e.target.value || undefined) as RequestType | undefined);
                  setPage(1);
                }}
              >
                <option value="">All types</option>
                <option value="NEW">New</option>
                <option value="AMENDMENT">Amendment</option>
                <option value="DELETION">Deletion</option>
              </select>
              <select
                className="form-select"
                style={{ width: '170px' }}
                aria-label="Filter by request status"
                value={status ?? ''}
                onChange={(e) => {
                  setStatus((e.target.value || undefined) as RequestStatus | undefined);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="PENDING_HOD">Pending HOD</option>
                <option value="PENDING_MR">Pending MR</option>
                <option value="PENDING_IMS">Pending IMS Admin</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          }
        />

        {query.isLoading ? (
          <Spinner label="Loading requests..." />
        ) : query.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load requests.</div>
          </div>
        ) : !query.data || query.data.data.length === 0 ? (
          <EmptyState
            title={mode === 'inbox' ? 'Inbox is clear' : 'No submitted requests'}
            description={
              mode === 'inbox'
                ? 'There are no requests currently awaiting your decision.'
                : 'Upload and submit a document to start an approval cycle.'
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Request</th>
                    <th scope="col">Document ID</th>
                    <th scope="col">Title</th>
                    <th scope="col">Type</th>
                    <th scope="col">Status</th>
                    <th scope="col">Requested By</th>
                    <th scope="col">Submitted (IST)</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.data.map((req) => (
                    <tr key={req.id}>
                      <td>
                        <Link to={`/requests/${req.id}`}>#{req.id}</Link>
                      </td>
                      <td className="mono">
                        <Link to={`/requests/${req.id}`}>{req.revision.documentCode}</Link>
                      </td>
                      <td>{req.revision.title}</td>
                      <td>
                        <StatusBadge status={req.type} />
                      </td>
                      <td>
                        <StatusBadge status={req.status} />
                      </td>
                      <td>{req.requestedByName}</td>
                      <td className="tabular">{formatDateTimeIST(req.createdAt)}</td>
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

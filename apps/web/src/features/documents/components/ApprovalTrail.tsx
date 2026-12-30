import { Link } from 'react-router';
import type { DocumentRequestHistoryDto } from '@ims/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatDateTimeIST } from '../../../lib/format';

export function ApprovalTrail({ requests }: { requests: DocumentRequestHistoryDto[] }) {
  if (requests.length === 0) {
    return (
      <EmptyState
        title="No approval history yet"
        description="Submit this draft to begin the three-level approval cycle."
      />
    );
  }

  return (
    <div className="stack">
      {requests.map((req) => (
        <article key={req.id} className="card" style={{ boxShadow: 'none' }}>
          <div className="card-header">
            <div className="row-actions">
              <Link to={`/requests/${req.id}`}>
                <strong>Request #{req.id}</strong>
              </Link>
              <StatusBadge status={req.type} />
              <StatusBadge status={req.status} />
            </div>
            <span className="form-hint tabular">
              Requested by {req.requestedByName} · {formatDateTimeIST(req.createdAt)}
            </span>
          </div>
          <div className="card-body stack" style={{ gap: 'var(--space-3)' }}>
            {req.reason ? (
              <p>
                <strong>Reason:</strong> {req.reason}
              </p>
            ) : null}
            {req.actions.length === 0 ? (
              <p className="form-hint">Waiting for the first approver decision.</p>
            ) : (
              <ul className="timeline">
                {req.actions.map((action) => (
                  <li
                    key={action.id}
                    className={`timeline-item ${action.decision === 'APPROVE' ? 'approved' : 'rejected'}`}
                  >
                    <div className="row-actions">
                      <strong>{action.level.replaceAll('_', ' ')}</strong>
                      <StatusBadge status={action.decision} />
                      <span className="form-hint">
                        {action.actorName} · {formatDateTimeIST(action.createdAt)}
                      </span>
                    </div>
                    {action.remarks ? <p>{action.remarks}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

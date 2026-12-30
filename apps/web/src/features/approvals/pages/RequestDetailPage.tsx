import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { formatDateTimeIST, formatFileSize } from '../../../lib/format';
import { getRevisionFileUrl } from '../../documents/api';
import { useApproveRequest, useRejectRequest, useRequestDetail } from '../hooks';
import { DecisionDialog } from '../components/DecisionDialog';

export function RequestDetailPage() {
  const { id } = useParams();
  const requestId = Number(id);
  const query = useRequestDetail(requestId);
  const approveMutation = useApproveRequest(requestId);
  const rejectMutation = useRejectRequest(requestId);
  const { showToast } = useToast();

  const [dialogMode, setDialogMode] = useState<'approve' | 'reject' | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  if (query.isLoading) {
    return <Spinner label="Loading request..." />;
  }

  if (query.isError || !query.data) {
    return (
      <div className="stack">
        <div className="alert alert-error" role="alert">
          Request not found or you do not have access to view it.
        </div>
        <Link to="/requests/mine" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
          Back to Requests
        </Link>
      </div>
    );
  }

  const req = query.data;
  const isPdf = req.file.mimeType === 'application/pdf';

  const handleConfirmDecision = async (remarks: string) => {
    setDialogError(null);
    try {
      if (dialogMode === 'approve') {
        const res = await approveMutation.mutateAsync({
          version: req.version,
          remarks: remarks || undefined,
        });
        showToast(
          res.status === 'APPROVED'
            ? 'Request approved and completed.'
            : `Approved. Moved to ${res.status.replaceAll('_', ' ')}.`,
          'success',
        );
      } else if (dialogMode === 'reject') {
        await rejectMutation.mutateAsync({
          version: req.version,
          remarks,
        });
        showToast('Request rejected and returned to requester.', 'success');
      }
      setDialogMode(null);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Unable to save decision.';
      setDialogError(msg);
      if (err instanceof ApiClientError && err.code === 'STALE_VERSION') {
        showToast(msg, 'error');
      }
    }
  };

  return (
    <div className="stack">
      <div className="breadcrumbs">
        <Link to="/approvals">Approvals</Link>
        <span aria-hidden="true">/</span>
        <span>Request #{req.id}</span>
      </div>

      <div className="page-header">
        <div className="page-header-meta">
          <div className="row-actions">
            <h1>Request #{req.id}</h1>
            <StatusBadge status={req.type} />
            <StatusBadge status={req.status} />
          </div>
          <span className="mono page-subtitle">{req.revision.documentCode}</span>
        </div>
        <div className="row-actions">
          <Link to={`/documents/${req.document.id}`} className="btn btn-secondary">
            Open Document
          </Link>
          {req.canAct ? (
            <>
              <Button
                variant="danger"
                onClick={() => {
                  setDialogError(null);
                  setDialogMode('reject');
                }}
              >
                Reject
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setDialogError(null);
                  setDialogMode('approve');
                }}
              >
                Approve
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <h2>Request Summary</h2>
        </div>
        <div className="card-body stack">
          <div className="meta-grid">
            <div className="meta-item">
              <span className="meta-label">Document Title</span>
              <span className="meta-value">{req.revision.title}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Division</span>
              <span className="meta-value">{req.documentDivisionName}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Department</span>
              <span className="meta-value">{req.documentDepartmentName}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Section</span>
              <span className="meta-value">{req.documentSectionName}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Requested By</span>
              <span className="meta-value">{req.requestedByName}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Submitted (IST)</span>
              <span className="meta-value tabular">{formatDateTimeIST(req.createdAt)}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">File</span>
              <span className="meta-value">
                {req.file.originalName} ({formatFileSize(req.file.sizeBytes)})
              </span>
            </div>
          </div>

          {req.reason ? (
            <div className="alert alert-warning">
              <strong>Reason:</strong> {req.reason}
            </div>
          ) : null}

          <div className="row-actions">
            {isPdf ? (
              <a
                href={getRevisionFileUrl(req.document.id, req.revision.id, 'inline')}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
              >
                View PDF
              </a>
            ) : null}
            <a
              href={getRevisionFileUrl(req.document.id, req.revision.id, 'attachment')}
              className="btn btn-secondary btn-sm"
            >
              Download File
            </a>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>Decision Trail</h2>
        </div>
        <div className="card-body">
          {req.actions.length === 0 ? (
            <p className="form-hint">No decisions recorded yet.</p>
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
      </section>

      <DecisionDialog
        open={dialogMode !== null}
        mode={dialogMode ?? 'approve'}
        submitting={approveMutation.isPending || rejectMutation.isPending}
        error={dialogError}
        onClose={() => setDialogMode(null)}
        onConfirm={(remarks) => void handleConfirmDecision(remarks)}
      />
    </div>
  );
}

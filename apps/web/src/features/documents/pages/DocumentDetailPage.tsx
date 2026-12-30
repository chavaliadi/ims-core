import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { FileInput } from '../../../components/ui/FileInput';
import { FormField } from '../../../components/ui/FormField';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { formatDateIST, formatDateTimeIST, formatFileSize } from '../../../lib/format';
import { useCurrentUser } from '../../auth/hooks';
import { getRevisionFileUrl } from '../api';
import { useDocumentDetail, useEditRevision, useSubmitDocument } from '../hooks';
import { ApprovalTrail } from '../components/ApprovalTrail';
import { AmendmentForm } from '../components/AmendmentForm';
import { DeletionForm } from '../components/DeletionForm';

export function DocumentDetailPage() {
  const { id } = useParams();
  const docId = Number(id);
  const { data: user } = useCurrentUser();
  const detailQuery = useDocumentDetail(docId);
  const editMutation = useEditRevision(docId);
  const submitMutation = useSubmitDocument(docId);
  const { showToast } = useToast();

  const [editTitle, setEditTitle] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [panel, setPanel] = useState<'none' | 'amend' | 'delete'>('none');
  const submitKeyRef = useRef<string>(crypto.randomUUID());

  const doc = detailQuery.data;
  const editableRev = doc?.revisions.find(
    (r) =>
      (r.status === 'DRAFT' || r.status === 'REJECTED') &&
      user !== null &&
      user !== undefined &&
      r.createdBy === user.id,
  );

  useEffect(() => {
    if (editableRev) {
      setEditTitle(editableRev.title);
    }
  }, [editableRev?.id, editableRev?.title]);

  if (detailQuery.isLoading) {
    return <Spinner label="Loading document..." />;
  }

  if (detailQuery.isError || !doc) {
    return (
      <div className="stack">
        <div className="alert alert-error" role="alert">
          {detailQuery.error instanceof ApiClientError && detailQuery.error.status === 404
            ? 'Document not found or you do not have access to view it.'
            : 'Unable to load document details.'}
        </div>
        <Link to="/documents" className="btn btn-secondary" style={{ alignSelf: 'flex-start' }}>
          Back to Documents
        </Link>
      </div>
    );
  }

  const currentRev =
    doc.revisions.find((r) => r.id === doc.currentRevisionId) ?? doc.revisions[0] ?? null;

  const handleSaveRevision = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editableRev) return;
    setActionError(null);

    const formData = new FormData();
    formData.append('version', String(editableRev.version));
    if (editTitle.trim()) {
      formData.append('title', editTitle.trim());
    }
    if (editFile) {
      formData.append('file', editFile);
    }

    try {
      await editMutation.mutateAsync({ revId: editableRev.id, formData });
      setEditFile(null);
      showToast('Revision saved.', 'success');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save revision.');
    }
  };

  const handleSubmitDraft = async () => {
    if (!editableRev) return;
    setActionError(null);
    try {
      await submitMutation.mutateAsync({
        docId: doc.id,
        body: { revisionId: editableRev.id, version: editableRev.version },
        idempotencyKey: submitKeyRef.current,
      });
      submitKeyRef.current = crypto.randomUUID();
      showToast('Submitted for HOD approval.', 'success');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to submit revision.');
    }
  };

  return (
    <div className="stack">
      <div className="breadcrumbs">
        <Link to="/documents">Documents</Link>
        <span aria-hidden="true">/</span>
        <span className="mono">{doc.baseCode}</span>
      </div>

      <div className="page-header">
        <div className="page-header-meta">
          <div className="row-actions">
            <h1>{currentRev ? currentRev.title : doc.baseCode}</h1>
            <StatusBadge status={doc.state} />
          </div>
          <span className="mono page-subtitle">{currentRev?.documentCode ?? doc.baseCode}</span>
        </div>
        <div className="row-actions">
          {doc.openRequestId ? (
            <Link to={`/requests/${doc.openRequestId}`} className="btn btn-secondary">
              View Open Request #{doc.openRequestId}
            </Link>
          ) : null}
          {doc.canRequestAmendment ? (
            <Button
              variant={panel === 'amend' ? 'primary' : 'secondary'}
              onClick={() => setPanel((prev) => (prev === 'amend' ? 'none' : 'amend'))}
            >
              Request Amendment
            </Button>
          ) : null}
          {doc.canRequestDeletion ? (
            <Button
              variant={panel === 'delete' ? 'danger' : 'secondary'}
              onClick={() => setPanel((prev) => (prev === 'delete' ? 'none' : 'delete'))}
            >
              Request Deletion
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      ) : null}

      <section className="card">
        <div className="card-header">
          <h2>Document Metadata</h2>
        </div>
        <div className="card-body meta-grid">
          <div className="meta-item">
            <span className="meta-label">Base Code</span>
            <span className="meta-value mono">{doc.baseCode}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Division</span>
            <span className="meta-value">
              {doc.division.code} — {doc.division.name}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Department</span>
            <span className="meta-value">
              {doc.department.code} — {doc.department.name}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Section</span>
            <span className="meta-value">
              {doc.section.code} — {doc.section.name}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Standard</span>
            <span className="meta-value">{doc.standard.code}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Category</span>
            <span className="meta-value">
              {doc.category.code} — {doc.category.name}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Created By</span>
            <span className="meta-value">{doc.createdByName}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Created (IST)</span>
            <span className="meta-value tabular">{formatDateTimeIST(doc.createdAt)}</span>
          </div>
        </div>
      </section>

      {doc.canEditDraft && editableRev ? (
        <section className="card">
          <div className="card-header">
            <div className="row-actions">
              <h2>
                {editableRev.status === 'REJECTED' ? 'Revise Rejected Draft' : 'Edit Draft'} (
                <span className="mono">{editableRev.documentCode}</span>)
              </h2>
              <StatusBadge status={editableRev.status} />
            </div>
          </div>
          <div className="card-body">
            <form onSubmit={(e) => void handleSaveRevision(e)} className="form-stack">
              <FormField label="Revision Title" htmlFor="edit-rev-title" required>
                <input
                  id="edit-rev-title"
                  className="form-input"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </FormField>
              <FileInput
                id="edit-rev-file"
                label="Replace File (optional)"
                file={editFile}
                onChange={setEditFile}
              />
              <div className="row-actions">
                <Button type="submit" variant="secondary" disabled={editMutation.isPending}>
                  {editMutation.isPending ? 'Saving...' : 'Save Changes'}
                </Button>
                {doc.canSubmitDraft ? (
                  <Button
                    variant="primary"
                    disabled={submitMutation.isPending || editMutation.isPending}
                    onClick={() => void handleSubmitDraft()}
                  >
                    {submitMutation.isPending
                      ? 'Submitting...'
                      : editableRev.status === 'REJECTED'
                        ? 'Resubmit for Approval'
                        : 'Submit for Approval'}
                  </Button>
                ) : null}
              </div>
            </form>
          </div>
        </section>
      ) : null}

      {panel === 'amend' && doc.canRequestAmendment && currentRev ? (
        <section className="card">
          <div className="card-header">
            <h2>Request Amendment</h2>
          </div>
          <div className="card-body">
            <AmendmentForm
              docId={doc.id}
              currentTitle={currentRev.title}
              onSuccess={() => setPanel('none')}
            />
          </div>
        </section>
      ) : null}

      {panel === 'delete' && doc.canRequestDeletion ? (
        <section className="card">
          <div className="card-header">
            <h2>Request Deletion</h2>
          </div>
          <div className="card-body">
            <DeletionForm docId={doc.id} onSuccess={() => setPanel('none')} />
          </div>
        </section>
      ) : null}

      <section className="card">
        <div className="card-header">
          <h2>Revisions</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Revision Code</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">Effective Date</th>
                <th scope="col">File</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {doc.revisions.map((rev) => {
                const isPdf = rev.file.mimeType === 'application/pdf';
                return (
                  <tr key={rev.id}>
                    <td className="mono">{rev.documentCode}</td>
                    <td>
                      <div>{rev.title}</div>
                      {rev.changeSummary ? (
                        <div className="form-hint">Change: {rev.changeSummary}</div>
                      ) : null}
                    </td>
                    <td>
                      <StatusBadge status={rev.status} />
                    </td>
                    <td className="tabular">{formatDateIST(rev.effectiveDate)}</td>
                    <td>
                      <div>{rev.file.originalName}</div>
                      <div className="form-hint tabular">{formatFileSize(rev.file.sizeBytes)}</div>
                    </td>
                    <td>
                      <div className="row-actions">
                        {isPdf ? (
                          <a
                            href={getRevisionFileUrl(doc.id, rev.id, 'inline')}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-ghost btn-sm"
                          >
                            View
                          </a>
                        ) : null}
                        <a
                          href={getRevisionFileUrl(doc.id, rev.id, 'attachment')}
                          className="btn btn-secondary btn-sm"
                        >
                          Download
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h2>Approval History</h2>
        </div>
        <div className="card-body">
          <ApprovalTrail requests={doc.requests} />
        </div>
      </section>
    </div>
  );
}

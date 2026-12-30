import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createDocumentBodySchema } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FileInput } from '../../../components/ui/FileInput';
import { FormField } from '../../../components/ui/FormField';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { useCurrentUser } from '../../auth/hooks';
import { useLookups, useSubmitDocument, useUploadDocument } from '../hooks';

export function UploadPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { data: user } = useCurrentUser();
  const lookups = useLookups({});
  const uploadMutation = useUploadDocument();
  const submitMutation = useSubmitDocument();

  const [title, setTitle] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [standardId, setStandardId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uploadKeyRef = useRef<string>(crypto.randomUUID());
  const submitKeyRef = useRef<string>(crypto.randomUUID());

  if (lookups.isLoading || !user) {
    return <Spinner label="Loading upload options..." />;
  }

  const isAdmin = user.roles.includes('IMS_ADMIN');
  const assignedIds = new Set(user.assignments.map((a) => a.sectionId));
  const allowedSections = (lookups.data?.sections ?? []).filter(
    (sec) => isAdmin || assignedIds.has(sec.id),
  );

  const handleSave = async (andSubmit: boolean) => {
    setError(null);
    const parsed = createDocumentBodySchema.safeParse({
      title,
      sectionId: sectionId ? Number(sectionId) : 0,
      standardId: standardId ? Number(standardId) : 0,
      categoryId: categoryId ? Number(categoryId) : 0,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please fill in all required fields.');
      return;
    }
    if (!file) {
      setError('Attach a PDF, DOCX, or XLSX file.');
      return;
    }

    const formData = new FormData();
    formData.append('title', parsed.data.title);
    formData.append('sectionId', String(parsed.data.sectionId));
    formData.append('standardId', String(parsed.data.standardId));
    formData.append('categoryId', String(parsed.data.categoryId));
    formData.append('file', file);

    try {
      const created = await uploadMutation.mutateAsync({
        formData,
        idempotencyKey: uploadKeyRef.current,
      });
      uploadKeyRef.current = crypto.randomUUID();

      if (andSubmit) {
        await submitMutation.mutateAsync({
          docId: created.id,
          body: { revisionId: created.revision.id, version: created.revision.version },
          idempotencyKey: submitKeyRef.current,
        });
        submitKeyRef.current = crypto.randomUUID();
        showToast('Document uploaded and submitted for HOD approval.', 'success');
      } else {
        showToast('Draft document saved.', 'success');
      }
      navigate(`/documents/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Upload failed. Please try again.');
    }
  };

  const pending = uploadMutation.isPending || submitMutation.isPending;

  return (
    <div className="stack">
      <div className="breadcrumbs">
        <Link to="/documents">Documents</Link>
        <span aria-hidden="true">/</span>
        <span>Upload</span>
      </div>

      <div className="page-header">
        <div className="page-header-meta">
          <h1>Upload Controlled Document</h1>
          <p className="page-subtitle">
            The document number is assigned automatically when the draft is created.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-body">
          {allowedSections.length === 0 ? (
            <div className="alert alert-warning">
              You are not assigned to any active section. Ask an IMS Admin to assign your section before uploading.
            </div>
          ) : (
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSave(false);
              }}
              noValidate
            >
              {error ? (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              ) : null}

              <FormField label="Document Title" htmlFor="upload-title" required>
                <input
                  id="upload-title"
                  className="form-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. RECORD OF FIRE EXTINGUISHER"
                />
              </FormField>

              <div className="form-grid">
                <FormField label="Section" htmlFor="upload-section" required>
                  <select
                    id="upload-section"
                    className="form-select"
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                  >
                    <option value="">Select section...</option>
                    {allowedSections.map((sec) => {
                      const div = lookups.data?.divisions.find((d) => d.id === sec.divisionId);
                      const dept = lookups.data?.departments.find((d) => d.id === sec.departmentId);
                      return (
                        <option key={sec.id} value={sec.id}>
                          {div?.code ?? ''} / {dept?.name ?? ''} / {sec.code} — {sec.name}
                        </option>
                      );
                    })}
                  </select>
                </FormField>

                <FormField label="Standard" htmlFor="upload-standard" required>
                  <select
                    id="upload-standard"
                    className="form-select"
                    value={standardId}
                    onChange={(e) => setStandardId(e.target.value)}
                  >
                    <option value="">Select standard...</option>
                    {lookups.data?.standards.map((std) => (
                      <option key={std.id} value={std.id}>
                        {std.code} — {std.name}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Category" htmlFor="upload-category" required>
                  <select
                    id="upload-category"
                    className="form-select"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">Select category...</option>
                    {lookups.data?.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.code} — {cat.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FileInput
                id="upload-file"
                label="Document File"
                file={file}
                onChange={setFile}
                required
              />

              <div className="row-actions">
                <Button type="submit" variant="secondary" disabled={pending}>
                  {uploadMutation.isPending ? 'Saving...' : 'Save Draft'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={pending}
                  onClick={() => void handleSave(true)}
                >
                  {pending ? 'Submitting...' : 'Save & Submit for Approval'}
                </Button>
                <Link to="/documents" className="btn btn-ghost">
                  Cancel
                </Link>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

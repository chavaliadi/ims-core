import { useRef, useState } from 'react';
import { createAmendmentBodySchema } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FileInput } from '../../../components/ui/FileInput';
import { FormField } from '../../../components/ui/FormField';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { useCreateAmendment } from '../hooks';

export interface AmendmentFormProps {
  docId: number;
  currentTitle: string;
  onSuccess: () => void;
}

export function AmendmentForm({ docId, currentTitle, onSuccess }: AmendmentFormProps) {
  const [title, setTitle] = useState(currentTitle);
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const mutation = useCreateAmendment(docId);
  const { showToast } = useToast();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = createAmendmentBodySchema.safeParse({ title, reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid title and reason.');
      return;
    }
    if (!file) {
      setError('Attach the revised PDF, DOCX, or XLSX file.');
      return;
    }

    const formData = new FormData();
    formData.append('title', parsed.data.title);
    formData.append('reason', parsed.data.reason);
    formData.append('file', file);

    try {
      await mutation.mutateAsync({ formData, idempotencyKey: idempotencyKeyRef.current });
      idempotencyKeyRef.current = crypto.randomUUID();
      showToast('Amendment draft created. Review and submit when ready.', 'success');
      onSuccess();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create amendment draft.');
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="form-stack" noValidate>
      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <FormField label="Revised Title" htmlFor="amend-title" required>
        <input
          id="amend-title"
          className="form-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </FormField>
      <FormField label="Reason for Amendment" htmlFor="amend-reason" required>
        <textarea
          id="amend-reason"
          className="form-textarea"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Describe what changed in this revision."
        />
      </FormField>
      <FileInput
        id="amend-file"
        label="Revised Document File"
        file={file}
        onChange={setFile}
        required
      />
      <div className="row-actions">
        <Button type="submit" variant="primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Creating Draft...' : 'Create Amendment Draft'}
        </Button>
      </div>
    </form>
  );
}

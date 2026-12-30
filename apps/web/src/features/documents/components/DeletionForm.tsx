import { useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { useCreateDeletionRequest } from '../hooks';

export interface DeletionFormProps {
  docId: number;
  onSuccess: () => void;
}

export function DeletionForm({ docId, onSuccess }: DeletionFormProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());
  const mutation = useCreateDeletionRequest(docId);
  const { showToast } = useToast();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (reason.trim().length === 0) {
      setError('Give a reason for requesting deletion.');
      return;
    }

    try {
      await mutation.mutateAsync({
        reason: reason.trim(),
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = crypto.randomUUID();
      showToast('Deletion request sent for HOD approval.', 'success');
      onSuccess();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to request deletion.');
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="form-stack" noValidate>
      {error ? (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      ) : null}
      <p className="form-hint">
        The document stays published and readable until HOD, MR, and IMS Admin approve this deletion request.
      </p>
      <FormField label="Reason for Deletion" htmlFor="deletion-reason" required>
        <textarea
          id="deletion-reason"
          className="form-textarea"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this document should be retired."
        />
      </FormField>
      <div className="row-actions">
        <Button type="submit" variant="danger" disabled={mutation.isPending}>
          {mutation.isPending ? 'Submitting...' : 'Submit Deletion Request'}
        </Button>
      </div>
    </form>
  );
}

import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';

export interface DecisionDialogProps {
  open: boolean;
  mode: 'approve' | 'reject';
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (remarks: string) => void;
}

export function DecisionDialog({
  open,
  mode,
  submitting,
  error,
  onClose,
  onConfirm,
}: DecisionDialogProps) {
  const [remarks, setRemarks] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRemarks('');
      setLocalError(null);
    }
  }, [open, mode]);

  const handleConfirm = () => {
    if (mode === 'reject' && remarks.trim().length === 0) {
      setLocalError('Give a reason for rejection.');
      return;
    }
    setLocalError(null);
    onConfirm(remarks.trim());
  };

  return (
    <Modal
      open={open}
      title={mode === 'approve' ? 'Approve Request' : 'Reject Request'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant={mode === 'approve' ? 'primary' : 'danger'}
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting
              ? 'Saving...'
              : mode === 'approve'
                ? 'Confirm Approval'
                : 'Confirm Rejection'}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        {error || localError ? (
          <div className="alert alert-error" role="alert">
            {localError ?? error}
          </div>
        ) : null}
        <FormField
          label={mode === 'approve' ? 'Remarks (optional)' : 'Reason for Rejection'}
          htmlFor="decision-remarks"
          required={mode === 'reject'}
        >
          <textarea
            id="decision-remarks"
            className="form-textarea"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={
              mode === 'approve'
                ? 'Optional verification notes...'
                : 'Explain what needs to be revised.'
            }
          />
        </FormField>
      </div>
    </Modal>
  );
}

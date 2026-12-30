import { useEffect, useState } from 'react';
import {
  createApproverMappingBodySchema,
  type AdminUserDto,
  type ApproverLevel,
  type CreateApproverMappingBody,
  type LookupsResponseDto,
} from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';

export interface MappingFormProps {
  open: boolean;
  users: AdminUserDto[];
  usersPage: number;
  usersPageSize: number;
  usersTotal: number;
  usersLoading: boolean;
  onUsersPageChange: (nextPage: number) => void;
  lookups?: LookupsResponseDto;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: CreateApproverMappingBody) => void;
}

export function MappingForm({
  open,
  users,
  usersPage,
  usersPageSize,
  usersTotal,
  usersLoading,
  onUsersPageChange,
  lookups,
  submitting,
  error,
  onClose,
  onSubmit,
}: MappingFormProps) {
  const [level, setLevel] = useState<ApproverLevel>('HOD');
  const [userId, setUserId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLevel('HOD');
    setUserId('');
    setDivisionId('');
    setDepartmentId('');
    setLocalError(null);
  }, [open]);

  const eligibleUsers = users.filter((u) => u.isActive && u.roles.includes(level));

  const handleConfirm = () => {
    setLocalError(null);
    const parsed = createApproverMappingBodySchema.safeParse({
      level,
      userId: Number(userId),
      divisionId: Number(divisionId),
      departmentId: level === 'HOD' ? (departmentId ? Number(departmentId) : null) : null,
    });
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message ?? 'Please check mapping fields.');
      return;
    }
    onSubmit(parsed.data);
  };

  return (
    <Modal
      open={open}
      title="Add Approver Mapping"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Mapping'}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        {localError || error ? (
          <div className="alert alert-error" role="alert">
            {localError ?? error}
          </div>
        ) : null}

        <FormField label="Approval Level" htmlFor="map-level" required>
          <select
            id="map-level"
            className="form-select"
            value={level}
            onChange={(e) => {
              const next = e.target.value as ApproverLevel;
              setLevel(next);
              setUserId('');
              if (next === 'MR') setDepartmentId('');
            }}
          >
            <option value="HOD">HOD (Level 1 — per Division &amp; Department)</option>
            <option value="MR">MR (Level 2 — per Division)</option>
          </select>
        </FormField>

        <FormField label="Approver User" htmlFor="map-user" required>
          <select
            id="map-user"
            className="form-select"
            value={userId}
            disabled={usersLoading}
            onChange={(e) => setUserId(e.target.value)}
          >
            <option value="">Select user with {level} role...</option>
            {eligibleUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.email})
              </option>
            ))}
          </select>
          {usersLoading ? (
            <Spinner label="Loading users..." />
          ) : eligibleUsers.length === 0 ? (
            <div className="form-hint">No active users with the selected role on this page.</div>
          ) : null}
          <Pagination
            page={usersPage}
            pageSize={usersPageSize}
            total={usersTotal}
            onPageChange={onUsersPageChange}
            label="Approver user pages"
          />
        </FormField>

        <FormField label="Division" htmlFor="map-div" required>
          <select
            id="map-div"
            className="form-select"
            value={divisionId}
            onChange={(e) => setDivisionId(e.target.value)}
          >
            <option value="">Select division...</option>
            {lookups?.divisions.map((div) => (
              <option key={div.id} value={div.id}>
                {div.code} — {div.name}
              </option>
            ))}
          </select>
        </FormField>

        {level === 'HOD' ? (
          <FormField label="Department" htmlFor="map-dept" required>
            <select
              id="map-dept"
              className="form-select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">Select department...</option>
              {lookups?.departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}
      </div>
    </Modal>
  );
}

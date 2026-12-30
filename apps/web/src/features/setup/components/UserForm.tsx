import { useEffect, useState } from 'react';
import {
  ROLE_LABELS,
  ROLES,
  createUserBodySchema,
  type AdminUserDto,
  type CreateUserBody,
  type LookupsResponseDto,
  type Role,
} from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';

export interface UserFormProps {
  open: boolean;
  initial: AdminUserDto | null;
  lookups?: LookupsResponseDto;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: CreateUserBody) => void;
}

export function UserForm({
  open,
  initial,
  lookups,
  submitting,
  error,
  onClose,
  onSubmit,
}: UserFormProps) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [roles, setRoles] = useState<Role[]>(['USER']);
  const [sectionIds, setSectionIds] = useState<number[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setEmail(initial?.email ?? '');
    setFullName(initial?.fullName ?? '');
    setEmployeeCode(initial?.employeeCode ?? '');
    setIsActive(initial?.isActive ?? true);
    setRoles(initial ? [...initial.roles] : ['USER']);
    setSectionIds(initial ? [...initial.sectionIds] : []);
  }, [open, initial]);

  const toggleRole = (role: Role) => {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  };

  const toggleSection = (sectionId: number) => {
    setSectionIds((prev) =>
      prev.includes(sectionId)
        ? prev.filter((item) => item !== sectionId)
        : [...prev, sectionId],
    );
  };

  const handleConfirm = () => {
    setLocalError(null);
    const parsed = createUserBodySchema.safeParse({
      email,
      fullName,
      employeeCode: employeeCode.trim() === '' ? null : employeeCode.trim(),
      isActive,
      roles,
      sectionIds,
    });
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message ?? 'Please check user details.');
      return;
    }
    onSubmit(parsed.data);
  };

  return (
    <Modal
      open={open}
      title={initial ? 'Edit User' : 'Add User'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Saving...' : 'Save User'}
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

        <div className="form-grid">
          <FormField label="Email" htmlFor="usr-email" required>
            <input
              id="usr-email"
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
          <FormField label="Full Name" htmlFor="usr-name" required>
            <input
              id="usr-name"
              className="form-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </FormField>
          <FormField label="Employee Code" htmlFor="usr-code">
            <input
              id="usr-code"
              className="form-input"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
            />
          </FormField>
        </div>

        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend className="form-label" style={{ marginBottom: 'var(--space-2)' }}>
            Roles *
          </legend>
          <div className="checkbox-grid">
            {ROLES.map((role) => (
              <label key={role} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={roles.includes(role)}
                  onChange={() => toggleRole(role)}
                />
                {ROLE_LABELS[role]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend className="form-label" style={{ marginBottom: 'var(--space-2)' }}>
            Assigned Sections
          </legend>
          <div className="stack" style={{ gap: 'var(--space-2)' }}>
            {lookups?.sections.map((sec) => {
              const div = lookups.divisions.find((d) => d.id === sec.divisionId);
              const dept = lookups.departments.find((d) => d.id === sec.departmentId);
              return (
                <label key={sec.id} className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={sectionIds.includes(sec.id)}
                    onChange={() => toggleSection(sec.id)}
                  />
                  {div?.code ?? ''} / {dept?.name ?? ''} / {sec.code} — {sec.name}
                </label>
              );
            })}
          </div>
        </fieldset>

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Active account
        </label>
      </div>
    </Modal>
  );
}

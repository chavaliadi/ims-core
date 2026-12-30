import { useState } from 'react';
import { ROLE_LABELS, type AdminUserDto, type CreateUserBody } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useToast } from '../../../components/ui/Toast';
import { Pagination } from '../../../components/ui/Pagination';
import { ApiClientError } from '../../../lib/apiClient';
import { useLookups } from '../../documents/hooks';
import { useAdminUsers, useCreateUser, useUpdateUser } from '../hooks';
import { UserForm } from '../components/UserForm';

export function UsersPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUserDto | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { showToast } = useToast();

  const lookups = useLookups({});
  const pageSize = 50;
  const usersQuery = useAdminUsers({ page, pageSize, includeInactive: true });
  const createMutation = useCreateUser();
  const updateMutation = useUpdateUser();

  const handleSave = async (body: CreateUserBody) => {
    setFormError(null);
    try {
      if (editing) {
        await updateMutation.mutateAsync({ id: editing.id, body });
        showToast('User updated.', 'success');
      } else {
        await createMutation.mutateAsync(body);
        showToast('User created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save user.');
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Users &amp; Roles</h1>
          <p className="page-subtitle">Pre-provision SSO users, roles, and assigned sections</p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setEditing(null);
            setFormError(null);
            setModalOpen(true);
          }}
        >
          Add User
        </Button>
      </div>

      <section className="card">
        {usersQuery.isLoading ? (
          <Spinner label="Loading users..." />
        ) : usersQuery.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load users.</div>
          </div>
        ) : !usersQuery.data || usersQuery.data.data.length === 0 ? (
          <EmptyState title="No users found" />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Roles</th>
                    <th scope="col">Sections</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {usersQuery.data.data.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div>{u.fullName}</div>
                        {u.employeeCode ? (
                          <div className="form-hint mono">{u.employeeCode}</div>
                        ) : null}
                      </td>
                      <td>{u.email}</td>
                      <td>{u.roles.map((r) => ROLE_LABELS[r]).join(', ')}</td>
                      <td>
                        {u.assignments.length === 0
                          ? '—'
                          : u.assignments
                              .map((a) => `${a.divisionCode}/${a.departmentCode}/${a.sectionCode}`)
                              .join(', ')}
                      </td>
                      <td>
                        <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td>
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditing(u);
                            setFormError(null);
                            setModalOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={usersQuery.data.page}
              pageSize={usersQuery.data.pageSize}
              total={usersQuery.data.total}
              onPageChange={setPage}
              label="Users pages"
            />
          </>
        )}
      </section>

      <UserForm
        open={modalOpen}
        initial={editing}
        lookups={lookups.data}
        submitting={createMutation.isPending || updateMutation.isPending}
        error={formError}
        onClose={() => setModalOpen(false)}
        onSubmit={(body) => void handleSave(body)}
      />
    </div>
  );
}

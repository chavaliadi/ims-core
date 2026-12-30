import { useState } from 'react';
import type { CreateApproverMappingBody } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { useLookups } from '../../documents/hooks';
import {
  useAdminUsers,
  useApproverMappings,
  useCreateApproverMapping,
  useDeactivateApproverMapping,
} from '../hooks';
import { MappingForm } from '../components/MappingForm';

export function ApproverMappingPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mappingPage, setMappingPage] = useState(1);
  const [userPage, setUserPage] = useState(1);
  const { showToast } = useToast();

  const lookups = useLookups({});
  const pageSize = 50;
  const usersQuery = useAdminUsers({ page: userPage, pageSize, includeInactive: false });
  const mappingsQuery = useApproverMappings({
    page: mappingPage,
    pageSize,
    includeInactive: true,
  });
  const createMutation = useCreateApproverMapping();
  const deactivateMutation = useDeactivateApproverMapping();

  const handleCreate = async (body: CreateApproverMappingBody) => {
    setFormError(null);
    try {
      await createMutation.mutateAsync(body);
      showToast('Approver mapping saved.', 'success');
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save mapping.');
    }
  };

  const handleDeactivate = async (id: number) => {
    try {
      await deactivateMutation.mutateAsync(id);
      showToast('Approver mapping deactivated.', 'success');
    } catch (err) {
      showToast(err instanceof ApiClientError ? err.message : 'Unable to deactivate mapping.', 'error');
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Approver Mappings</h1>
          <p className="page-subtitle">
            Map HOD approvers to divisions and departments, and MR approvers to divisions
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setFormError(null);
            setUserPage(1);
            setModalOpen(true);
          }}
        >
          Add Mapping
        </Button>
      </div>

      <section className="card">
        {mappingsQuery.isLoading ? (
          <Spinner label="Loading approver mappings..." />
        ) : mappingsQuery.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load approver mappings.</div>
          </div>
        ) : !mappingsQuery.data || mappingsQuery.data.data.length === 0 ? (
          <EmptyState title="No approver mappings found" />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Level</th>
                    <th scope="col">Approver</th>
                    <th scope="col">Division</th>
                    <th scope="col">Department</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mappingsQuery.data.data.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <StatusBadge status={m.level} />
                      </td>
                      <td>
                        <div>{m.userName}</div>
                        <div className="form-hint">{m.userEmail}</div>
                      </td>
                      <td>
                        {m.divisionCode} — {m.divisionName}
                      </td>
                      <td>
                        {m.departmentName
                          ? `${m.departmentCode} — ${m.departmentName}`
                          : 'All departments'}
                      </td>
                      <td>
                        <StatusBadge status={m.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td>
                        {m.isActive ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={deactivateMutation.isPending}
                            onClick={() => void handleDeactivate(m.id)}
                          >
                            Deactivate
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={mappingsQuery.data.page}
              pageSize={mappingsQuery.data.pageSize}
              total={mappingsQuery.data.total}
              onPageChange={setMappingPage}
              label="Approver mappings pages"
            />
          </>
        )}
      </section>

      <MappingForm
        open={modalOpen}
        users={usersQuery.data?.data ?? []}
        usersPage={usersQuery.data?.page ?? userPage}
        usersPageSize={usersQuery.data?.pageSize ?? pageSize}
        usersTotal={usersQuery.data?.total ?? 0}
        usersLoading={usersQuery.isLoading}
        onUsersPageChange={setUserPage}
        lookups={lookups.data}
        submitting={createMutation.isPending}
        error={formError}
        onClose={() => setModalOpen(false)}
        onSubmit={(body) => void handleCreate(body)}
      />
    </div>
  );
}

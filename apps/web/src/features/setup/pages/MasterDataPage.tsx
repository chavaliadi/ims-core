import { useEffect, useState } from 'react';
import type {
  CategoryDto,
  DivisionDto,
  IsoClauseSectionDto,
  IsoClauseSubSectionDto,
  SectionDto,
} from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useToast } from '../../../components/ui/Toast';
import { ApiClientError } from '../../../lib/apiClient';
import { useLookups } from '../../documents/hooks';
import type { MasterEntity } from '../api';
import { useMasterList, useSaveMasterItem } from '../hooks';
import {
  MasterDataForm,
  type EditableMasterRecord,
} from '../components/MasterDataForm';

const ENTITY_TABS: Array<{ key: MasterEntity; label: string; singularLabel: string }> = [
  { key: 'divisions', label: 'Divisions', singularLabel: 'division' },
  { key: 'departments', label: 'Departments', singularLabel: 'department' },
  { key: 'sections', label: 'Sections', singularLabel: 'section' },
  { key: 'standards', label: 'Standards', singularLabel: 'standard' },
  { key: 'categories', label: 'Categories', singularLabel: 'category' },
  { key: 'iso-clauses', label: 'ISO Clauses', singularLabel: 'ISO Clause' },
  {
    key: 'iso-clause-sections',
    label: 'ISO Clause Sections',
    singularLabel: 'ISO Clause Section',
  },
  {
    key: 'iso-clause-sub-sections',
    label: 'ISO Clause Sub Sections',
    singularLabel: 'ISO Clause Sub Section',
  },
];

export function MasterDataPage({ initialEntity = 'divisions' }: { initialEntity?: MasterEntity }) {
  const [entity, setEntity] = useState<MasterEntity>(initialEntity);
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EditableMasterRecord>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { showToast } = useToast();

  const lookups = useLookups({});
  const pageSize = 50;
  const listQuery = useMasterList(entity, { page, pageSize, includeInactive: true });
  const saveMutation = useSaveMasterItem(entity);
  const activeTab = ENTITY_TABS.find((tab) => tab.key === entity);

  useEffect(() => {
    setEntity(initialEntity);
    setPage(1);
  }, [initialEntity]);

  const handleSave = async (body: Record<string, unknown>) => {
    setFormError(null);
    try {
      await saveMutation.mutateAsync({ id: editing?.id, body });
      showToast('Master data saved.', 'success');
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save record.');
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Master Data</h1>
          <p className="page-subtitle">
            Manage organization and ISO clause master data.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setEditing(null);
            setFormError(null);
            setModalOpen(true);
          }}
        >
          Add {activeTab?.singularLabel}
        </Button>
      </div>

      <div className="tabs-row" role="tablist" aria-label="Master data entities">
        {ENTITY_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={entity === tab.key}
            className={`tab-btn ${entity === tab.key ? 'active' : ''}`}
            onClick={() => {
              setEntity(tab.key);
              setPage(1);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="card">
        {listQuery.isLoading ? (
          <Spinner label={`Loading ${activeTab?.label ?? 'master data'}...`} />
        ) : listQuery.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load {entity}.</div>
          </div>
        ) : !listQuery.data || listQuery.data.data.length === 0 ? (
          <EmptyState title={`No ${activeTab?.label ?? 'master records'} found`} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Name</th>
                    {entity === 'sections' ? <th scope="col">Division / Dept</th> : null}
                    {entity === 'divisions' ? <th scope="col">Coordinates</th> : null}
                    {entity === 'categories' ? <th scope="col">Pyramid Level</th> : null}
                    {entity === 'iso-clause-sections' ? <th scope="col">ISO Clause</th> : null}
                    {entity === 'iso-clause-sub-sections' ? (
                      <th scope="col">ISO Clause / Section</th>
                    ) : null}
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {listQuery.data.data.map((row) => (
                    <tr key={row.id}>
                      <td className="mono">{row.code}</td>
                      <td>{row.name}</td>
                      {entity === 'sections' ? (
                        <td>
                          {(row as SectionDto).divisionCode} / {(row as SectionDto).departmentName}
                        </td>
                      ) : null}
                      {entity === 'divisions' ? (
                        <td className="tabular">
                          {(row as DivisionDto).latitude !== null &&
                          (row as DivisionDto).longitude !== null
                            ? `${(row as DivisionDto).latitude}, ${(row as DivisionDto).longitude}`
                            : '—'}
                        </td>
                      ) : null}
                      {entity === 'categories' ? (
                        <td className="tabular">
                          {(row as CategoryDto).pyramidLevel
                            ? `L${(row as CategoryDto).pyramidLevel}`
                            : '—'}
                        </td>
                      ) : null}
                      {entity === 'iso-clause-sections' ? (
                        <td>
                          {(row as IsoClauseSectionDto).isoClauseCode} /{' '}
                          {(row as IsoClauseSectionDto).isoClauseName}
                        </td>
                      ) : null}
                      {entity === 'iso-clause-sub-sections' ? (
                        <td>
                          {(row as IsoClauseSubSectionDto).isoClauseCode} /{' '}
                          {(row as IsoClauseSubSectionDto).isoClauseSectionCode} /{' '}
                          {(row as IsoClauseSubSectionDto).isoClauseSectionName}
                        </td>
                      ) : null}
                      <td>
                        <StatusBadge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td>
                        <Button
                          size="sm"
                          onClick={() => {
                            setEditing(row);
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
              page={listQuery.data.page}
              pageSize={listQuery.data.pageSize}
              total={listQuery.data.total}
              onPageChange={setPage}
              label={`${activeTab?.label ?? entity} pages`}
            />
          </>
        )}
      </section>

      <MasterDataForm
        open={modalOpen}
        entity={entity}
        initial={editing}
        lookups={lookups.data}
        submitting={saveMutation.isPending}
        error={formError}
        onClose={() => setModalOpen(false)}
        onSubmit={(body) => void handleSave(body)}
      />
    </div>
  );
}

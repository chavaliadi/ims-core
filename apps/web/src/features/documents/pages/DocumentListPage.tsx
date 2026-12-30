import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { DOCUMENT_LIST_STATUSES, type DocumentListStatus } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar, type FilterChip } from '../../../components/ui/FilterBar';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatDateIST } from '../../../lib/format';
import { useDocuments, useLookups } from '../hooks';
import { getRevisionFileUrl } from '../api';
import {
  AdvancedSearchModal,
  type SearchFilterValues,
} from '../components/AdvancedSearchModal';

const STATUS_TABS: Array<{ value: DocumentListStatus; label: string }> = [
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DELETED', label: 'Deleted' },
];

function parseStatus(raw: string | null): DocumentListStatus {
  if (raw && (DOCUMENT_LIST_STATUSES as readonly string[]).includes(raw)) {
    return raw as DocumentListStatus;
  }
  return 'PUBLISHED';
}

export function DocumentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const status = parseStatus(searchParams.get('status'));
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const documentId = searchParams.get('documentId') ?? undefined;
  const q = searchParams.get('q') ?? undefined;
  const divisionId = searchParams.get('divisionId')
    ? Number(searchParams.get('divisionId'))
    : undefined;
  const departmentId = searchParams.get('departmentId')
    ? Number(searchParams.get('departmentId'))
    : undefined;
  const sectionId = searchParams.get('sectionId')
    ? Number(searchParams.get('sectionId'))
    : undefined;
  const categoryId = searchParams.get('categoryId')
    ? Number(searchParams.get('categoryId'))
    : undefined;

  const [quickQuery, setQuickQuery] = useState(q ?? '');

  const lookups = useLookups({});
  const docsQuery = useDocuments({
    page,
    pageSize: 20,
    status,
    documentId,
    q,
    divisionId,
    departmentId,
    sectionId,
    categoryId,
  });

  const updateParams = (patch: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === '') next.delete(k);
      else next.set(k, String(v));
    }
    setSearchParams(next);
  };

  const applyAdvanced = (values: SearchFilterValues) => {
    updateParams({
      documentId: values.documentId,
      q: values.q,
      divisionId: values.divisionId,
      departmentId: values.departmentId,
      sectionId: values.sectionId,
      categoryId: values.categoryId,
      page: 1,
    });
    setQuickQuery(values.q ?? '');
  };

  const chips: FilterChip[] = [];
  if (documentId) {
    chips.push({
      key: 'docId',
      label: `ID: ${documentId}`,
      onRemove: () => updateParams({ documentId: undefined, page: 1 }),
    });
  }
  if (q) {
    chips.push({
      key: 'q',
      label: `Keyword: ${q}`,
      onRemove: () => {
        setQuickQuery('');
        updateParams({ q: undefined, page: 1 });
      },
    });
  }
  if (divisionId) {
    const divLabel = lookups.data?.divisions.find((d) => d.id === divisionId)?.code ?? divisionId;
    chips.push({
      key: 'div',
      label: `Division: ${divLabel}`,
      onRemove: () => updateParams({ divisionId: undefined, sectionId: undefined, page: 1 }),
    });
  }
  if (departmentId) {
    const deptLabel =
      lookups.data?.departments.find((d) => d.id === departmentId)?.name ?? departmentId;
    chips.push({
      key: 'dept',
      label: `Dept: ${deptLabel}`,
      onRemove: () => updateParams({ departmentId: undefined, sectionId: undefined, page: 1 }),
    });
  }
  if (sectionId) {
    const secLabel = lookups.data?.sections.find((s) => s.id === sectionId)?.code ?? sectionId;
    chips.push({
      key: 'sec',
      label: `Section: ${secLabel}`,
      onRemove: () => updateParams({ sectionId: undefined, page: 1 }),
    });
  }
  if (categoryId) {
    const catLabel = lookups.data?.categories.find((c) => c.id === categoryId)?.code ?? categoryId;
    chips.push({
      key: 'cat',
      label: `Category: ${catLabel}`,
      onRemove: () => updateParams({ categoryId: undefined, page: 1 }),
    });
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Documents</h1>
          <p className="page-subtitle">Browse, search, and download controlled ISO documents</p>
        </div>
        <div className="row-actions">
          <Button variant="secondary" onClick={() => setSearchModalOpen(true)}>
            Advanced Search
          </Button>
          <Link to="/documents/upload" className="btn btn-primary">
            Upload Document
          </Link>
        </div>
      </div>

      <div className="tabs-row" role="tablist" aria-label="Document status">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            className={`tab-btn ${status === tab.value ? 'active' : ''}`}
            onClick={() => updateParams({ status: tab.value, page: 1 })}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="card">
        <FilterBar
          chips={chips}
          onClearAll={() => {
            setQuickQuery('');
            setSearchParams({ status });
          }}
          left={
            <form
              className="filter-group"
              onSubmit={(event) => {
                event.preventDefault();
                updateParams({ q: quickQuery.trim() || undefined, page: 1 });
              }}
            >
              <input
                type="search"
                className="form-input"
                style={{ width: '240px' }}
                placeholder="Search by document ID or title..."
                aria-label="Search documents"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
              />
              <Button type="submit" size="sm">
                Search
              </Button>
            </form>
          }
        />

        {docsQuery.isLoading ? (
          <Spinner label="Loading documents..." />
        ) : docsQuery.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load documents.</div>
          </div>
        ) : !docsQuery.data || docsQuery.data.data.length === 0 ? (
          <EmptyState
            title="No documents found"
            description="Adjust your filters or upload a new document."
            action={
              <Link to="/documents/upload" className="btn btn-primary btn-sm">
                Upload Document
              </Link>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Document ID</th>
                    <th scope="col">Title</th>
                    <th scope="col">Division / Dept</th>
                    <th scope="col">Category</th>
                    <th scope="col">Status</th>
                    <th scope="col">Effective Date</th>
                    <th scope="col">File</th>
                  </tr>
                </thead>
                <tbody>
                  {docsQuery.data.data.map((doc) => {
                    const isPdf = doc.revision.mimeType === 'application/pdf';
                    return (
                      <tr key={`${doc.id}-${doc.revision.id}`}>
                        <td className="mono">
                          <Link to={`/documents/${doc.id}`}>{doc.revision.documentCode}</Link>
                        </td>
                        <td>
                          <Link to={`/documents/${doc.id}`}>{doc.revision.title}</Link>
                        </td>
                        <td>
                          {doc.divisionCode} / {doc.departmentName}
                        </td>
                        <td>{doc.categoryCode}</td>
                        <td>
                          <StatusBadge
                            status={
                              doc.openRequest ? doc.openRequest.status : doc.revision.status
                            }
                          />
                        </td>
                        <td className="tabular">{formatDateIST(doc.revision.effectiveDate)}</td>
                        <td>
                          <div className="row-actions">
                            {isPdf ? (
                              <a
                                href={getRevisionFileUrl(doc.id, doc.revision.id, 'inline')}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-ghost btn-sm"
                              >
                                View
                              </a>
                            ) : null}
                            <a
                              href={getRevisionFileUrl(doc.id, doc.revision.id, 'attachment')}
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
            <Pagination
              page={docsQuery.data.page}
              pageSize={docsQuery.data.pageSize}
              total={docsQuery.data.total}
              onPageChange={(nextPage) => updateParams({ page: nextPage })}
            />
          </>
        )}
      </section>

      <AdvancedSearchModal
        open={searchModalOpen}
        initial={{ documentId, q, divisionId, departmentId, sectionId, categoryId }}
        lookups={lookups.data}
        onClose={() => setSearchModalOpen(false)}
        onApply={applyAdvanced}
      />
    </div>
  );
}

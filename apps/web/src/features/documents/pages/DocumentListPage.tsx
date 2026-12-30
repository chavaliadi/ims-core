import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  DOCUMENT_LIST_FILTER_STATUSES,
  type DocumentListFilterStatus,
  type DocumentListItemDto,
  type DocumentListStatus,
  type ReportType,
} from '@ims/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { formatDateDDMMYYYY } from '../../../lib/format';
import { buildReportExcelUrl } from '../../reports/api';
import { useDocuments, useLookups } from '../hooks';
import { getRevisionFileUrl } from '../api';
import {
  AdvancedSearchModal,
  type SearchFilterValues,
} from '../components/AdvancedSearchModal';

const STATUS_META: Record<DocumentListFilterStatus, { label: string; toneClass: string }> = {
  ALL: { label: 'All', toneClass: 'tone-all' },
  PUBLISHED: { label: 'Approved', toneClass: 'tone-approved' },
  UNDER_REVIEW: { label: 'Under Review', toneClass: 'tone-review' },
  DRAFT: { label: 'Draft', toneClass: 'tone-draft' },
  REJECTED: { label: 'Rejected', toneClass: 'tone-rejected' },
  DELETED: { label: 'Deleted', toneClass: 'tone-deleted' },
};

const REPORT_TYPE_FOR_STATUS: Partial<Record<DocumentListStatus, ReportType>> = {
  PUBLISHED: 'approved',
  UNDER_REVIEW: 'pending',
  DELETED: 'deleted',
};

function parseStatus(raw: string | null): DocumentListFilterStatus {
  if (raw && (DOCUMENT_LIST_FILTER_STATUSES as readonly string[]).includes(raw)) {
    return raw as DocumentListFilterStatus;
  }
  return 'PUBLISHED';
}

function ApprovalStatusBox({ doc }: { doc: DocumentListItemDto }) {
  const levels: Array<{ key: 'HOD' | 'MR' | 'IMS_ADMIN'; label: string }> = [
    { key: 'HOD', label: 'HOD' },
    { key: 'MR', label: 'MR' },
    { key: 'IMS_ADMIN', label: 'IMS' },
  ];

  const byLevel = new Map(doc.lastApprovals.map((entry) => [entry.level, entry.decision]));

  return (
    <div className="approval-status-box" aria-label="Approval status">
      {levels.map(({ key, label }) => {
        const decision = byLevel.get(key);
        const stateClass =
          decision === 'APPROVE' ? 'approved' : decision === 'REJECT' ? 'rejected' : 'pending';
        const glyph = decision === 'APPROVE' ? '✓' : decision === 'REJECT' ? '✕' : '•';
        const text =
          decision === 'APPROVE'
            ? `${label} Approved`
            : decision === 'REJECT'
              ? `${label} Rejected`
              : `${label} Pending`;
        return (
          <div key={key} className={`approval-status-line ${stateClass}`}>
            <span aria-hidden="true">{glyph}</span>
            <span>{text}</span>
          </div>
        );
      })}
    </div>
  );
}

export function DocumentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  const status = parseStatus(searchParams.get('status'));
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1);
  const pageSize = 20;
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

  const lookups = useLookups({});
  const docsQuery = useDocuments({
    page,
    pageSize,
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
      status: values.status,
      documentId: values.documentId,
      q: values.q,
      divisionId: values.divisionId,
      departmentId: values.departmentId,
      sectionId: values.sectionId,
      categoryId: values.categoryId,
      page: 1,
    });
  };

  const clearFilters = () => {
    setSearchParams({ status: 'PUBLISHED' });
  };

  const selectedDivision = lookups.data?.divisions.find((d) => d.id === divisionId);
  const selectedDepartment = lookups.data?.departments.find((d) => d.id === departmentId);
  const selectedSection = lookups.data?.sections.find((s) => s.id === sectionId);
  const selectedCategory = lookups.data?.categories.find((c) => c.id === categoryId);

  const reportType = status === 'ALL' ? undefined : REPORT_TYPE_FOR_STATUS[status];
  const exportUrl = reportType
    ? buildReportExcelUrl(reportType, {
        documentId,
        q,
        divisionId,
        departmentId,
        sectionId,
        categoryId,
      })
    : null;

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Documents</h1>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span>Documents</span>
          </nav>
        </div>

        <div className="circle-toolbar" role="toolbar" aria-label="Document actions">
          <Link
            to="/documents/upload"
            className="circle-action-btn"
            aria-label="Upload document"
            title="Upload Document"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
          <button
            type="button"
            className="circle-action-btn"
            aria-label="Advanced search"
            title="Advanced Search"
            onClick={() => setSearchModalOpen(true)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>
          <button
            type="button"
            className="circle-action-btn"
            aria-label="Clear filters"
            title="Clear Filters"
            onClick={clearFilters}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
              <path d="M4 20L20 4" />
            </svg>
          </button>
          <button
            type="button"
            className="circle-action-btn"
            aria-label="Reload documents"
            title="Reload"
            onClick={() => void docsQuery.refetch()}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </button>
          {exportUrl ? (
            <a
              href={exportUrl}
              className="circle-action-btn"
              aria-label="Export to Excel"
              title="Export Excel (.xlsx)"
              download
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12" />
                <path d="M7 10l5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
            </a>
          ) : (
            <button
              type="button"
              className="circle-action-btn"
              aria-label="Export unavailable for drafts or rejected documents"
              title="Export is available for Approved, Under Review, and Deleted views"
              disabled
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3v12" />
                <path d="M7 10l5 5 5-5" />
                <path d="M5 21h14" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <section className="card">
        <div className="criteria-bar" role="region" aria-label="Search criteria">
          <span className="criteria-heading">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            Search Criteria:
          </span>

          <span className="criteria-item">
            <span>Document Type -</span>
            <select
              aria-label="Document status"
              className={`status-pill-select ${STATUS_META[status].toneClass}`}
              value={status}
              onChange={(e) => updateParams({ status: e.target.value, page: 1 })}
            >
              {DOCUMENT_LIST_FILTER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_META[value].label}
                </option>
              ))}
            </select>
          </span>

          <span className="criteria-item">
            <span>Division -</span>
            <span className="criteria-pill">
              {selectedDivision ? `${selectedDivision.name}-${selectedDivision.code}` : 'All'}
              {selectedDivision ? (
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove division filter"
                  onClick={() => updateParams({ divisionId: undefined, sectionId: undefined, page: 1 })}
                >
                  ×
                </button>
              ) : null}
            </span>
          </span>

          <span className="criteria-item">
            <span>Department -</span>
            <span className="criteria-pill">
              {selectedDepartment ? selectedDepartment.name.toUpperCase() : 'All'}
              {selectedDepartment ? (
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove department filter"
                  onClick={() => updateParams({ departmentId: undefined, sectionId: undefined, page: 1 })}
                >
                  ×
                </button>
              ) : null}
            </span>
          </span>

          <span className="criteria-item">
            <span>Section -</span>
            <span className="criteria-pill">
              {selectedSection ? selectedSection.name.toUpperCase() : 'All'}
              {selectedSection ? (
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove section filter"
                  onClick={() => updateParams({ sectionId: undefined, page: 1 })}
                >
                  ×
                </button>
              ) : null}
            </span>
          </span>

          <span className="criteria-item">
            <span>Category -</span>
            <span className="criteria-pill">
              {selectedCategory ? selectedCategory.name.toUpperCase() : 'All'}
              {selectedCategory ? (
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove category filter"
                  onClick={() => updateParams({ categoryId: undefined, page: 1 })}
                >
                  ×
                </button>
              ) : null}
            </span>
          </span>

          {documentId ? (
            <span className="criteria-item">
              <span>Document ID -</span>
              <span className="criteria-pill">
                {documentId}
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove document ID filter"
                  onClick={() => updateParams({ documentId: undefined, page: 1 })}
                >
                  ×
                </button>
              </span>
            </span>
          ) : null}

          {q ? (
            <span className="criteria-item">
              <span>Keyword -</span>
              <span className="criteria-pill">
                {q}
                <button
                  type="button"
                  className="criteria-pill-remove"
                  aria-label="Remove keyword filter"
                  onClick={() => updateParams({ q: undefined, page: 1 })}
                >
                  ×
                </button>
              </span>
            </span>
          ) : null}
        </div>

        {docsQuery.isLoading ? (
          <Spinner label="Loading documents..." />
        ) : docsQuery.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load documents.</div>
          </div>
        ) : !docsQuery.data || docsQuery.data.data.length === 0 ? (
          <EmptyState
            title="No documents found"
            description="Adjust your search criteria or upload a new document."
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
                    <th scope="col" className="table-col-center">
                      S.No.
                    </th>
                    <th scope="col">Document ID</th>
                    <th scope="col">Document Title</th>
                    <th scope="col">Date</th>
                    <th scope="col">Doc. No.</th>
                    <th scope="col">Division</th>
                    <th scope="col">Department</th>
                    <th scope="col">Section</th>
                    <th scope="col">Actions / Approval Status</th>
                  </tr>
                </thead>
                <tbody>
                  {docsQuery.data.data.map((doc, index) => {
                    const isPdf = doc.revision.mimeType === 'application/pdf';
                    const serialNo = (docsQuery.data.page - 1) * docsQuery.data.pageSize + index + 1;
                    const displayDate = formatDateDDMMYYYY(doc.revision.effectiveDate ?? doc.createdAt);
                    return (
                      <tr key={`${doc.id}-${doc.revision.id}`}>
                        <td className="tabular table-col-center">{serialNo}</td>
                        <td className="mono">
                          <Link to={`/documents/${doc.id}`}>{doc.revision.documentCode}</Link>
                        </td>
                        <td>
                          <Link to={`/documents/${doc.id}`}>{doc.revision.title.toUpperCase()}</Link>
                        </td>
                        <td className="tabular nowrap">{displayDate}</td>
                        <td className="tabular table-col-center">{doc.docNo}</td>
                        <td>
                          {doc.divisionName}-{doc.divisionCode}
                        </td>
                        <td>{doc.departmentName.toUpperCase()}</td>
                        <td>{doc.sectionName.toUpperCase()}</td>
                        <td>
                          <div className="doc-row-icons">
                            {isPdf ? (
                              <a
                                href={getRevisionFileUrl(doc.id, doc.revision.id, 'inline')}
                                target="_blank"
                                rel="noreferrer"
                                className="doc-row-icon-link"
                                aria-label={`View ${doc.revision.documentCode}`}
                                title="View PDF"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                  <path d="M12 5C6.5 5 2 9.5 1 12c1 2.5 5.5 7 11 7s10-4.5 11-7c-1-2.5-5.5-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 7a4.5 4.5 0 0 1 0 9.5zm0-7A2.5 2.5 0 1 0 12 14a2.5 2.5 0 0 0 0-5z" />
                                </svg>
                              </a>
                            ) : null}
                            <a
                              href={getRevisionFileUrl(doc.id, doc.revision.id, 'attachment')}
                              className="doc-row-icon-link"
                              aria-label={`Download ${doc.revision.documentCode}`}
                              title="Download file"
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M12 3v12" />
                                <path d="M7 10l5 5 5-5" />
                                <path d="M5 20h14" />
                              </svg>
                            </a>
                          </div>
                          <ApprovalStatusBox doc={doc} />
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
        initial={{ status, documentId, q, divisionId, departmentId, sectionId, categoryId }}
        lookups={lookups.data}
        showDocumentType
        onClose={() => setSearchModalOpen(false)}
        onApply={applyAdvanced}
      />
    </div>
  );
}

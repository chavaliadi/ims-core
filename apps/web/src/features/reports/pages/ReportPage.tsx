import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  REPORT_TYPES,
  type ApprovedReportRowDto,
  type DeletedReportRowDto,
  type PendingReportRowDto,
  type ReportType,
} from '@ims/shared';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { formatDateDDMMYYYY } from '../../../lib/format';
import { getRevisionFileUrl } from '../../documents/api';
import {
  AdvancedSearchModal,
  type SearchFilterValues,
} from '../../documents/components/AdvancedSearchModal';
import { useLookups } from '../../documents/hooks';
import { buildReportExcelUrl } from '../api';
import { useReport } from '../hooks';

const TITLES: Record<ReportType, string> = {
  approved: 'Approved Documents',
  pending: 'Pending Requests',
  deleted: 'Deleted Documents',
};

function isValidReportType(value: string | undefined): value is ReportType {
  return Boolean(value && (REPORT_TYPES as readonly string[]).includes(value));
}

export function ReportPage() {
  const { type } = useParams();
  const reportType: ReportType = isValidReportType(type) ? type : 'approved';

  const [page, setPage] = useState(1);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [documentId, setDocumentId] = useState<string | undefined>(undefined);
  const [q, setQ] = useState<string | undefined>(undefined);
  const [divisionId, setDivisionId] = useState<number | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [sectionId, setSectionId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);

  const lookups = useLookups({});
  const query = useReport(reportType, {
    page,
    pageSize: 20,
    documentId,
    q,
    divisionId,
    departmentId,
    sectionId,
    categoryId,
  });

  const clearAll = () => {
    setDocumentId(undefined);
    setQ(undefined);
    setDivisionId(undefined);
    setDepartmentId(undefined);
    setSectionId(undefined);
    setCategoryId(undefined);
    setPage(1);
  };

  const applyFilters = (values: SearchFilterValues) => {
    setDocumentId(values.documentId);
    setQ(values.q);
    setDivisionId(values.divisionId);
    setDepartmentId(values.departmentId);
    setSectionId(values.sectionId);
    setCategoryId(values.categoryId);
    setPage(1);
  };

  const exportUrl = buildReportExcelUrl(reportType, {
    documentId,
    q,
    divisionId,
    departmentId,
    sectionId,
    categoryId,
  });

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>{TITLES[reportType]}</h1>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/reports/approved">Reports</Link>
            <span aria-hidden="true">/</span>
            <span>{TITLES[reportType]}</span>
          </nav>
        </div>

        <div className="circle-toolbar" role="toolbar" aria-label="Report actions">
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
            onClick={clearAll}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 5h18l-7 8v6l-4-2v-4L3 5z" />
              <path d="M4 20L20 4" />
            </svg>
          </button>
          <button
            type="button"
            className="circle-action-btn"
            aria-label="Reload report"
            title="Reload"
            onClick={() => void query.refetch()}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
              <path d="M21 3v5h-5" />
            </svg>
          </button>
          <a
            href={exportUrl}
            className="circle-action-btn"
            aria-label="Export Excel"
            title="Export Excel (.xlsx)"
            download
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12" />
              <path d="M7 10l5 5 5-5" />
              <path d="M5 21h14" />
            </svg>
          </a>
        </div>
      </div>

      <section className="card">
        {query.isLoading ? (
          <Spinner label="Loading report..." />
        ) : query.isError ? (
          <div className="card-body">
            <div className="alert alert-error">Failed to load report.</div>
          </div>
        ) : !query.data || query.data.data.length === 0 ? (
          <EmptyState title="No matching records" description="Try adjusting the report filters." />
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
                    <th scope="col" className="table-col-center">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reportType === 'approved'
                    ? (query.data.data as ApprovedReportRowDto[]).map((row, index) => {
                        const serialNo = (query.data.page - 1) * query.data.pageSize + index + 1;
                        const isPdf = row.mimeType === 'application/pdf';
                        return (
                          <tr key={row.documentId}>
                            <td className="tabular table-col-center">{serialNo}</td>
                            <td className="mono">
                              <Link to={`/documents/${row.documentId}`}>{row.documentCode}</Link>
                            </td>
                            <td>
                              <Link to={`/documents/${row.documentId}`}>
                                {row.title.toUpperCase()}
                              </Link>
                            </td>
                            <td className="tabular nowrap">
                              {formatDateDDMMYYYY(row.effectiveDate ?? row.approvedAt)}
                            </td>
                            <td className="tabular table-col-center">{row.docNo}</td>
                            <td>
                              {row.divisionName}-{row.divisionCode}
                            </td>
                            <td>{row.departmentName.toUpperCase()}</td>
                            <td>{row.sectionName.toUpperCase()}</td>
                            <td className="table-col-center">
                              <div className="doc-row-icons">
                                {isPdf ? (
                                  <a
                                    href={getRevisionFileUrl(row.documentId, row.revisionId, 'inline')}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="doc-row-icon-link"
                                    aria-label={`View ${row.documentCode}`}
                                    title="View PDF"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                      <path d="M12 5C6.5 5 2 9.5 1 12c1 2.5 5.5 7 11 7s10-4.5 11-7c-1-2.5-5.5-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 7a4.5 4.5 0 0 1 0 9.5zm0-7A2.5 2.5 0 1 0 12 14a2.5 2.5 0 0 0 0-5z" />
                                    </svg>
                                  </a>
                                ) : null}
                                <a
                                  href={getRevisionFileUrl(row.documentId, row.revisionId, 'attachment')}
                                  className="doc-row-icon-link"
                                  aria-label={`Download ${row.documentCode}`}
                                  title="Download file"
                                >
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M12 3v12" />
                                    <path d="M7 10l5 5 5-5" />
                                    <path d="M5 20h14" />
                                  </svg>
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    : reportType === 'pending'
                      ? (query.data.data as PendingReportRowDto[]).map((row, index) => {
                          const serialNo = (query.data.page - 1) * query.data.pageSize + index + 1;
                          const isPdf = row.mimeType === 'application/pdf';
                          return (
                            <tr key={row.requestId}>
                              <td className="tabular table-col-center">{serialNo}</td>
                              <td className="mono">
                                <Link to={`/requests/${row.requestId}`}>{row.documentCode}</Link>
                              </td>
                              <td>
                                <Link to={`/requests/${row.requestId}`}>
                                  {row.title.toUpperCase()}
                                </Link>
                              </td>
                              <td className="tabular nowrap">{formatDateDDMMYYYY(row.createdAt)}</td>
                              <td className="tabular table-col-center">{row.docNo}</td>
                              <td>
                                {row.divisionName}-{row.divisionCode}
                              </td>
                              <td>{row.departmentName.toUpperCase()}</td>
                              <td>{row.sectionName.toUpperCase()}</td>
                              <td className="table-col-center">
                                <div className="doc-row-icons">
                                  {isPdf ? (
                                    <a
                                      href={getRevisionFileUrl(row.documentId, row.revisionId, 'inline')}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="doc-row-icon-link"
                                      aria-label={`View ${row.documentCode}`}
                                      title="View PDF"
                                    >
                                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <path d="M12 5C6.5 5 2 9.5 1 12c1 2.5 5.5 7 11 7s10-4.5 11-7c-1-2.5-5.5-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 7a4.5 4.5 0 0 1 0 9.5zm0-7A2.5 2.5 0 1 0 12 14a2.5 2.5 0 0 0 0-5z" />
                                      </svg>
                                    </a>
                                  ) : null}
                                  <a
                                    href={getRevisionFileUrl(row.documentId, row.revisionId, 'attachment')}
                                    className="doc-row-icon-link"
                                    aria-label={`Download ${row.documentCode}`}
                                    title="Download file"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M12 3v12" />
                                      <path d="M7 10l5 5 5-5" />
                                      <path d="M5 20h14" />
                                    </svg>
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      : (query.data.data as DeletedReportRowDto[]).map((row, index) => {
                          const serialNo = (query.data.page - 1) * query.data.pageSize + index + 1;
                          const isPdf = row.mimeType === 'application/pdf';
                          return (
                            <tr key={row.documentId}>
                              <td className="tabular table-col-center">{serialNo}</td>
                              <td className="mono">
                                <Link to={`/documents/${row.documentId}`}>{row.documentCode}</Link>
                              </td>
                              <td>
                                <Link to={`/documents/${row.documentId}`}>
                                  {row.title.toUpperCase()}
                                </Link>
                              </td>
                              <td className="tabular nowrap">{formatDateDDMMYYYY(row.deletedAt)}</td>
                              <td className="tabular table-col-center">{row.docNo}</td>
                              <td>
                                {row.divisionName}-{row.divisionCode}
                              </td>
                              <td>{row.departmentName.toUpperCase()}</td>
                              <td>{row.sectionName.toUpperCase()}</td>
                              <td className="table-col-center">
                                <div className="doc-row-icons">
                                  {isPdf ? (
                                    <a
                                      href={getRevisionFileUrl(row.documentId, row.revisionId, 'inline')}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="doc-row-icon-link"
                                      aria-label={`View ${row.documentCode}`}
                                      title="View PDF"
                                    >
                                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                        <path d="M12 5C6.5 5 2 9.5 1 12c1 2.5 5.5 7 11 7s10-4.5 11-7c-1-2.5-5.5-7-11-7zm0 11.5A4.5 4.5 0 1 1 12 7a4.5 4.5 0 0 1 0 9.5zm0-7A2.5 2.5 0 1 0 12 14a2.5 2.5 0 0 0 0-5z" />
                                      </svg>
                                    </a>
                                  ) : null}
                                  <a
                                    href={getRevisionFileUrl(row.documentId, row.revisionId, 'attachment')}
                                    className="doc-row-icon-link"
                                    aria-label={`Download ${row.documentCode}`}
                                    title="Download file"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M12 3v12" />
                                      <path d="M7 10l5 5 5-5" />
                                      <path d="M5 20h14" />
                                    </svg>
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
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      <AdvancedSearchModal
        open={searchModalOpen}
        initial={{ documentId, q, divisionId, departmentId, sectionId, categoryId }}
        lookups={lookups.data}
        showDocumentType={false}
        onClose={() => setSearchModalOpen(false)}
        onApply={applyFilters}
      />
    </div>
  );
}

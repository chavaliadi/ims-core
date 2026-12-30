import { useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  REPORT_TYPES,
  type ApprovedReportRowDto,
  type DeletedReportRowDto,
  type PendingReportRowDto,
  type ReportType,
} from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { FilterBar, type FilterChip } from '../../../components/ui/FilterBar';
import { Pagination } from '../../../components/ui/Pagination';
import { Spinner } from '../../../components/ui/Spinner';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatDateIST, formatDateTimeIST } from '../../../lib/format';
import { useLookups } from '../../documents/hooks';
import { buildReportExcelUrl } from '../api';
import { useReport } from '../hooks';

const TITLES: Record<ReportType, string> = {
  approved: 'Approved Documents Report',
  pending: 'Pending Requests Report',
  deleted: 'Deleted Documents Report',
};

function isValidReportType(value: string | undefined): value is ReportType {
  return Boolean(value && (REPORT_TYPES as readonly string[]).includes(value));
}

export function ReportPage() {
  const { type } = useParams();
  const reportType: ReportType = isValidReportType(type) ? type : 'approved';

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState<string | undefined>(undefined);
  const [divisionId, setDivisionId] = useState<number | undefined>(undefined);
  const [departmentId, setDepartmentId] = useState<number | undefined>(undefined);
  const [categoryId, setCategoryId] = useState<number | undefined>(undefined);

  const lookups = useLookups({});
  const query = useReport(reportType, {
    page,
    pageSize: 20,
    q,
    divisionId,
    departmentId,
    categoryId,
  });

  const chips: FilterChip[] = [];
  if (q) chips.push({ key: 'q', label: `Search: ${q}`, onRemove: () => { setQ(undefined); setSearchInput(''); setPage(1); } });
  if (divisionId) {
    const label = lookups.data?.divisions.find((d) => d.id === divisionId)?.code ?? String(divisionId);
    chips.push({ key: 'div', label: `Division: ${label}`, onRemove: () => { setDivisionId(undefined); setPage(1); } });
  }
  if (departmentId) {
    const label = lookups.data?.departments.find((d) => d.id === departmentId)?.name ?? String(departmentId);
    chips.push({ key: 'dept', label: `Dept: ${label}`, onRemove: () => { setDepartmentId(undefined); setPage(1); } });
  }
  if (categoryId) {
    const label = lookups.data?.categories.find((c) => c.id === categoryId)?.code ?? String(categoryId);
    chips.push({ key: 'cat', label: `Category: ${label}`, onRemove: () => { setCategoryId(undefined); setPage(1); } });
  }

  const clearAll = () => {
    setQ(undefined);
    setSearchInput('');
    setDivisionId(undefined);
    setDepartmentId(undefined);
    setCategoryId(undefined);
    setPage(1);
  };

  const exportUrl = buildReportExcelUrl(reportType, { q, divisionId, departmentId, categoryId });

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>{TITLES[reportType]}</h1>
          <p className="page-subtitle">Scoped to your division unless signed in as IMS Admin</p>
        </div>
        <a href={exportUrl} className="btn btn-primary" download>
          Export Excel (.xlsx)
        </a>
      </div>

      <section className="card">
        <FilterBar
          chips={chips}
          onClearAll={clearAll}
          left={
            <form
              className="filter-group"
              onSubmit={(event) => {
                event.preventDefault();
                setQ(searchInput.trim() || undefined);
                setPage(1);
              }}
            >
              <input
                type="search"
                className="form-input"
                style={{ width: '210px' }}
                placeholder="Search ID or title..."
                aria-label="Search report"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <Button type="submit" size="sm">
                Apply
              </Button>
            </form>
          }
          right={
            <div className="filter-group">
              <select
                className="form-select"
                style={{ width: '140px' }}
                aria-label="Filter by division"
                value={divisionId ?? ''}
                onChange={(e) => {
                  setDivisionId(e.target.value ? Number(e.target.value) : undefined);
                  setPage(1);
                }}
              >
                <option value="">All divisions</option>
                {lookups.data?.divisions.map((div) => (
                  <option key={div.id} value={div.id}>
                    {div.code} — {div.name}
                  </option>
                ))}
              </select>
              <select
                className="form-select"
                style={{ width: '160px' }}
                aria-label="Filter by department"
                value={departmentId ?? ''}
                onChange={(e) => {
                  setDepartmentId(e.target.value ? Number(e.target.value) : undefined);
                  setPage(1);
                }}
              >
                <option value="">All departments</option>
                {lookups.data?.departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.code} — {dept.name}
                  </option>
                ))}
              </select>
              <select
                className="form-select"
                style={{ width: '140px' }}
                aria-label="Filter by category"
                value={categoryId ?? ''}
                onChange={(e) => {
                  setCategoryId(e.target.value ? Number(e.target.value) : undefined);
                  setPage(1);
                }}
              >
                <option value="">All categories</option>
                {lookups.data?.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.code} — {cat.name}
                  </option>
                ))}
              </select>
            </div>
          }
        />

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
              {reportType === 'approved' ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Document ID</th>
                      <th scope="col">Title</th>
                      <th scope="col">Division</th>
                      <th scope="col">Department</th>
                      <th scope="col">Category</th>
                      <th scope="col">Effective Date</th>
                      <th scope="col">Approved (IST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(query.data.data as ApprovedReportRowDto[]).map((row) => (
                      <tr key={row.documentId}>
                        <td className="mono">
                          <Link to={`/documents/${row.documentId}`}>{row.documentCode}</Link>
                        </td>
                        <td>{row.title}</td>
                        <td>{row.divisionName}</td>
                        <td>{row.departmentName}</td>
                        <td>{row.categoryName}</td>
                        <td className="tabular">{formatDateIST(row.effectiveDate)}</td>
                        <td className="tabular">{formatDateTimeIST(row.approvedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : reportType === 'pending' ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Request</th>
                      <th scope="col">Document ID</th>
                      <th scope="col">Title</th>
                      <th scope="col">Type</th>
                      <th scope="col">Status</th>
                      <th scope="col">Requested By</th>
                      <th scope="col">Submitted (IST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(query.data.data as PendingReportRowDto[]).map((row) => (
                      <tr key={row.requestId}>
                        <td>
                          <Link to={`/requests/${row.requestId}`}>#{row.requestId}</Link>
                        </td>
                        <td className="mono">{row.documentCode}</td>
                        <td>{row.title}</td>
                        <td>
                          <StatusBadge status={row.requestType} />
                        </td>
                        <td>
                          <StatusBadge status={row.status} />
                        </td>
                        <td>{row.requestedByName}</td>
                        <td className="tabular">{formatDateTimeIST(row.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Document ID</th>
                      <th scope="col">Title</th>
                      <th scope="col">Division</th>
                      <th scope="col">Department</th>
                      <th scope="col">Deleted (IST)</th>
                      <th scope="col">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(query.data.data as DeletedReportRowDto[]).map((row) => (
                      <tr key={row.documentId}>
                        <td className="mono">
                          <Link to={`/documents/${row.documentId}`}>{row.documentCode}</Link>
                        </td>
                        <td>{row.title}</td>
                        <td>{row.divisionName}</td>
                        <td>{row.departmentName}</td>
                        <td className="tabular">{formatDateTimeIST(row.deletedAt)}</td>
                        <td>{row.reason ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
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
    </div>
  );
}

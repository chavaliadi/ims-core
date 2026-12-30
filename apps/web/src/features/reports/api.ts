import type { PaginatedResponse, ReportRowDto, ReportType } from '@ims/shared';
import { apiRequest, buildApiUrl, buildQueryString } from '../../lib/apiClient';

export interface ReportFilterParams {
  page?: number;
  pageSize?: number;
  documentId?: string;
  q?: string;
  divisionId?: number;
  departmentId?: number;
  sectionId?: number;
  categoryId?: number;
  standardId?: number;
}

export function fetchReport(
  type: ReportType,
  params: ReportFilterParams,
): Promise<PaginatedResponse<ReportRowDto>> {
  const qs = buildQueryString({
    format: 'json',
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 20,
    documentId: params.documentId,
    q: params.q,
    divisionId: params.divisionId,
    departmentId: params.departmentId,
    sectionId: params.sectionId,
    categoryId: params.categoryId,
    standardId: params.standardId,
  });
  return apiRequest<PaginatedResponse<ReportRowDto>>(`/reports/${type}${qs}`);
}

export function buildReportExcelUrl(type: ReportType, params: ReportFilterParams): string {
  const qs = buildQueryString({
    format: 'xlsx',
    documentId: params.documentId,
    q: params.q,
    divisionId: params.divisionId,
    departmentId: params.departmentId,
    sectionId: params.sectionId,
    categoryId: params.categoryId,
    standardId: params.standardId,
  });
  return buildApiUrl(`/reports/${type}${qs}`);
}

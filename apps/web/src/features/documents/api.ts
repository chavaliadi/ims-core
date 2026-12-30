import type {
  CreateAmendmentResponseDto,
  DocumentDetailDto,
  DocumentListItemDto,
  DocumentListFilterStatus,
  LookupsResponseDto,
  PaginatedResponse,
  SubmitDocumentBody,
  SubmitDocumentResponseDto,
  UploadDocumentResponseDto,
} from '@ims/shared';
import { apiRequest, buildApiUrl, buildQueryString } from '../../lib/apiClient';

export interface ListDocumentsParams {
  page?: number;
  pageSize?: number;
  sort?: string;
  documentId?: string;
  q?: string;
  status?: DocumentListFilterStatus;
  divisionId?: number;
  departmentId?: number;
  sectionId?: number;
  categoryId?: number;
}

export function fetchLookups(params: { divisionId?: number; departmentId?: number } = {}) {
  const qs = buildQueryString(params);
  return apiRequest<LookupsResponseDto>(`/lookups${qs}`);
}

export function fetchDocuments(
  params: ListDocumentsParams,
): Promise<PaginatedResponse<DocumentListItemDto>> {
  const qs = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 20,
    sort: params.sort,
    documentId: params.documentId,
    q: params.q,
    status: params.status ?? 'PUBLISHED',
    divisionId: params.divisionId,
    departmentId: params.departmentId,
    sectionId: params.sectionId,
    categoryId: params.categoryId,
  });
  return apiRequest<PaginatedResponse<DocumentListItemDto>>(`/documents${qs}`);
}

export function fetchDocumentDetail(id: number): Promise<DocumentDetailDto> {
  return apiRequest<DocumentDetailDto>(`/documents/${id}`);
}

export function uploadDocument(
  formData: FormData,
  idempotencyKey: string,
): Promise<UploadDocumentResponseDto> {
  return apiRequest<UploadDocumentResponseDto>('/documents', {
    method: 'POST',
    formData,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export function editRevision(
  docId: number,
  revId: number,
  formData: FormData,
): Promise<{ id: number; title: string; version: number; fileId: string }> {
  return apiRequest(`/documents/${docId}/revisions/${revId}`, {
    method: 'PATCH',
    formData,
  });
}

export function submitDocument(
  docId: number,
  body: SubmitDocumentBody,
  idempotencyKey: string,
): Promise<SubmitDocumentResponseDto> {
  return apiRequest<SubmitDocumentResponseDto>(`/documents/${docId}/submit`, {
    method: 'POST',
    body,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export function createAmendment(
  docId: number,
  formData: FormData,
  idempotencyKey: string,
): Promise<CreateAmendmentResponseDto> {
  return apiRequest<CreateAmendmentResponseDto>(`/documents/${docId}/amendments`, {
    method: 'POST',
    formData,
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export function createDeletionRequest(
  docId: number,
  reason: string,
  idempotencyKey: string,
): Promise<SubmitDocumentResponseDto> {
  return apiRequest<SubmitDocumentResponseDto>(`/documents/${docId}/deletion-requests`, {
    method: 'POST',
    body: { reason },
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

export function getRevisionFileUrl(
  docId: number,
  revId: number,
  disposition: 'inline' | 'attachment',
): string {
  return buildApiUrl(`/documents/${docId}/revisions/${revId}/file?disposition=${disposition}`);
}

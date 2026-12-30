import type {
  ApproveRequestBody,
  ApproveRequestResponseDto,
  PaginatedResponse,
  RejectRequestBody,
  RejectRequestResponseDto,
  RequestBox,
  RequestDetailDto,
  RequestListItemDto,
  RequestStatus,
  RequestType,
} from '@ims/shared';
import { apiRequest, buildQueryString } from '../../lib/apiClient';

export interface ListRequestsParams {
  box: RequestBox;
  status?: RequestStatus;
  type?: RequestType;
  page?: number;
  pageSize?: number;
}

export function fetchRequests(
  params: ListRequestsParams,
): Promise<PaginatedResponse<RequestListItemDto>> {
  const qs = buildQueryString({
    box: params.box,
    status: params.status,
    type: params.type,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 20,
  });
  return apiRequest<PaginatedResponse<RequestListItemDto>>(`/requests${qs}`);
}

export function fetchRequestDetail(id: number): Promise<RequestDetailDto> {
  return apiRequest<RequestDetailDto>(`/requests/${id}`);
}

export function approveRequest(
  id: number,
  body: ApproveRequestBody,
): Promise<ApproveRequestResponseDto> {
  return apiRequest<ApproveRequestResponseDto>(`/requests/${id}/approve`, {
    method: 'POST',
    body,
  });
}

export function rejectRequest(
  id: number,
  body: RejectRequestBody,
): Promise<RejectRequestResponseDto> {
  return apiRequest<RejectRequestResponseDto>(`/requests/${id}/reject`, {
    method: 'POST',
    body,
  });
}

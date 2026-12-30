import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApproveRequestBody, RejectRequestBody } from '@ims/shared';
import {
  approveRequest,
  fetchRequestDetail,
  fetchRequests,
  rejectRequest,
  type ListRequestsParams,
} from './api';

export function useRequests(params: ListRequestsParams) {
  return useQuery({
    queryKey: ['requests', params],
    queryFn: () => fetchRequests(params),
  });
}

export function useRequestDetail(id: number) {
  return useQuery({
    queryKey: ['requests', 'detail', id],
    queryFn: () => fetchRequestDetail(id),
    enabled: Number.isFinite(id) && id > 0,
  });
}

function invalidateAfterDecision(queryClient: ReturnType<typeof useQueryClient>, requestId: number) {
  void queryClient.invalidateQueries({ queryKey: ['requests'] });
  void queryClient.invalidateQueries({ queryKey: ['requests', 'detail', requestId] });
  void queryClient.invalidateQueries({ queryKey: ['documents'] });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  void queryClient.invalidateQueries({ queryKey: ['reports'] });
}

export function useApproveRequest(requestId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ApproveRequestBody) => approveRequest(requestId, body),
    onSuccess: () => invalidateAfterDecision(queryClient, requestId),
    onError: () => invalidateAfterDecision(queryClient, requestId),
  });
}

export function useRejectRequest(requestId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RejectRequestBody) => rejectRequest(requestId, body),
    onSuccess: () => invalidateAfterDecision(queryClient, requestId),
    onError: () => invalidateAfterDecision(queryClient, requestId),
  });
}

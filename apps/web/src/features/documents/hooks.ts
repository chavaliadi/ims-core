import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SubmitDocumentBody } from '@ims/shared';
import {
  createAmendment,
  createDeletionRequest,
  editRevision,
  fetchDocumentDetail,
  fetchDocuments,
  fetchLookups,
  submitDocument,
  uploadDocument,
  type ListDocumentsParams,
} from './api';

export function useLookups(params: { divisionId?: number; departmentId?: number } = {}) {
  return useQuery({
    queryKey: ['lookups', params],
    queryFn: () => fetchLookups(params),
    staleTime: 60_000,
  });
}

export function useDocuments(params: ListDocumentsParams) {
  return useQuery({
    queryKey: ['documents', params],
    queryFn: () => fetchDocuments(params),
  });
}

export function useDocumentDetail(id: number) {
  return useQuery({
    queryKey: ['documents', 'detail', id],
    queryFn: () => fetchDocumentDetail(id),
    enabled: Number.isFinite(id) && id > 0,
  });
}

function invalidateWorkflow(queryClient: ReturnType<typeof useQueryClient>, docId?: number) {
  void queryClient.invalidateQueries({ queryKey: ['documents'] });
  if (docId) {
    void queryClient.invalidateQueries({ queryKey: ['documents', 'detail', docId] });
  }
  void queryClient.invalidateQueries({ queryKey: ['requests'] });
  void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  void queryClient.invalidateQueries({ queryKey: ['reports'] });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { formData: FormData; idempotencyKey: string }) =>
      uploadDocument(vars.formData, vars.idempotencyKey),
    onSuccess: (data) => invalidateWorkflow(queryClient, data.id),
  });
}

export function useEditRevision(docId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { revId: number; formData: FormData }) =>
      editRevision(docId, vars.revId, vars.formData),
    onSuccess: () => invalidateWorkflow(queryClient, docId),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents', 'detail', docId] });
    },
  });
}

export function useSubmitDocument(docId?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { docId: number; body: SubmitDocumentBody; idempotencyKey: string }) =>
      submitDocument(vars.docId, vars.body, vars.idempotencyKey),
    onSuccess: (_res, vars) => invalidateWorkflow(queryClient, docId ?? vars.docId),
    onError: (_err, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['documents', 'detail', docId ?? vars.docId] });
    },
  });
}

export function useCreateAmendment(docId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { formData: FormData; idempotencyKey: string }) =>
      createAmendment(docId, vars.formData, vars.idempotencyKey),
    onSuccess: () => invalidateWorkflow(queryClient, docId),
  });
}

export function useCreateDeletionRequest(docId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { reason: string; idempotencyKey: string }) =>
      createDeletionRequest(docId, vars.reason, vars.idempotencyKey),
    onSuccess: () => invalidateWorkflow(queryClient, docId),
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApproverLevel, CreateApproverMappingBody, CreateUserBody, UpdateUserBody } from '@ims/shared';
import {
  createApproverMapping,
  createMasterItem,
  createUser,
  deactivateApproverMapping,
  fetchApproverMappings,
  fetchMasterList,
  fetchUsers,
  updateMasterItem,
  updateUser,
  type MasterEntity,
} from './api';

export function useMasterList<E extends MasterEntity>(
  entity: E,
  params: { page?: number; pageSize?: number; q?: string; includeInactive?: boolean } = {},
) {
  return useQuery({
    queryKey: ['setup', entity, params],
    queryFn: () => fetchMasterList(entity, params),
  });
}

export function useSaveMasterItem<E extends MasterEntity>(entity: E) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id?: number; body: Record<string, unknown> }) =>
      vars.id !== undefined
        ? updateMasterItem(entity, vars.id, vars.body)
        : createMasterItem(entity, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['setup', entity] });
      void queryClient.invalidateQueries({ queryKey: ['lookups'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export function useAdminUsers(
  params: { page?: number; pageSize?: number; q?: string; includeInactive?: boolean } = {},
) {
  return useQuery({
    queryKey: ['setup', 'users', params],
    queryFn: () => fetchUsers(params),
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateUserBody) => createUser(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['setup', 'users'] });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: number; body: UpdateUserBody }) => updateUser(vars.id, vars.body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['setup', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
}

export function useApproverMappings(
  params: {
    page?: number;
    pageSize?: number;
    level?: ApproverLevel;
    includeInactive?: boolean;
  } = {},
) {
  return useQuery({
    queryKey: ['setup', 'approver-mappings', params],
    queryFn: () => fetchApproverMappings(params),
  });
}

export function useCreateApproverMapping() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateApproverMappingBody) => createApproverMapping(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['setup', 'approver-mappings'] });
    },
  });
}

export function useDeactivateApproverMapping() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deactivateApproverMapping(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['setup', 'approver-mappings'] });
    },
  });
}

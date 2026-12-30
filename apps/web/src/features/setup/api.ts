import type {
  AdminUserDto,
  ApproverLevel,
  ApproverMappingDto,
  CategoryDto,
  CreateApproverMappingBody,
  CreateUserBody,
  DepartmentDto,
  DivisionDto,
  IsoClauseDto,
  IsoClauseSectionDto,
  IsoClauseSubSectionDto,
  PaginatedResponse,
  SectionDto,
  StandardDto,
  UpdateUserBody,
} from '@ims/shared';
import { apiRequest, buildQueryString } from '../../lib/apiClient';

export type MasterEntity =
  | 'divisions'
  | 'departments'
  | 'sections'
  | 'standards'
  | 'categories'
  | 'iso-clauses'
  | 'iso-clause-sections'
  | 'iso-clause-sub-sections';

export type MasterItemMap = {
  divisions: DivisionDto;
  departments: DepartmentDto;
  sections: SectionDto;
  standards: StandardDto;
  categories: CategoryDto;
  'iso-clauses': IsoClauseDto;
  'iso-clause-sections': IsoClauseSectionDto;
  'iso-clause-sub-sections': IsoClauseSubSectionDto;
};

export function fetchMasterList<E extends MasterEntity>(
  entity: E,
  params: { page?: number; pageSize?: number; q?: string; includeInactive?: boolean } = {},
): Promise<PaginatedResponse<MasterItemMap[E]>> {
  const qs = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 50,
    q: params.q,
    includeInactive: params.includeInactive ?? true,
  });
  return apiRequest<PaginatedResponse<MasterItemMap[E]>>(`/setup/${entity}${qs}`);
}

export function createMasterItem<E extends MasterEntity>(
  entity: E,
  body: Record<string, unknown>,
): Promise<MasterItemMap[E]> {
  return apiRequest<MasterItemMap[E]>(`/setup/${entity}`, {
    method: 'POST',
    body,
  });
}

export function updateMasterItem<E extends MasterEntity>(
  entity: E,
  id: number,
  body: Record<string, unknown>,
): Promise<MasterItemMap[E]> {
  return apiRequest<MasterItemMap[E]>(`/setup/${entity}/${id}`, {
    method: 'PATCH',
    body,
  });
}

export function fetchUsers(
  params: { page?: number; pageSize?: number; q?: string; includeInactive?: boolean } = {},
): Promise<PaginatedResponse<AdminUserDto>> {
  const qs = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 50,
    q: params.q,
    includeInactive: params.includeInactive ?? true,
  });
  return apiRequest<PaginatedResponse<AdminUserDto>>(`/setup/users${qs}`);
}

export function createUser(body: CreateUserBody): Promise<AdminUserDto> {
  return apiRequest<AdminUserDto>('/setup/users', { method: 'POST', body });
}

export function updateUser(id: number, body: UpdateUserBody): Promise<AdminUserDto> {
  return apiRequest<AdminUserDto>(`/setup/users/${id}`, { method: 'PATCH', body });
}

export function fetchApproverMappings(
  params: {
    page?: number;
    pageSize?: number;
    level?: ApproverLevel;
    includeInactive?: boolean;
  } = {},
): Promise<PaginatedResponse<ApproverMappingDto>> {
  const qs = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 50,
    level: params.level,
    includeInactive: params.includeInactive ?? true,
  });
  return apiRequest<PaginatedResponse<ApproverMappingDto>>(`/setup/approver-mappings${qs}`);
}

export function createApproverMapping(
  body: CreateApproverMappingBody,
): Promise<ApproverMappingDto> {
  return apiRequest<ApproverMappingDto>('/setup/approver-mappings', { method: 'POST', body });
}

export function deactivateApproverMapping(id: number): Promise<void> {
  return apiRequest<void>(`/setup/approver-mappings/${id}`, { method: 'DELETE' });
}

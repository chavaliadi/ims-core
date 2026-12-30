import { z } from 'zod';
import {
  DOCUMENT_STATES,
  REQUEST_BOXES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  REVISION_STATUSES,
} from './enums.js';
import { positiveIntIdSchema, booleanQuerySchema } from './common.schema.js';
import type { ApprovalActionDto } from './document.schema.js';

export const REQUEST_SORT_KEYS = [
  'createdAt',
  '-createdAt',
  'status',
  '-status',
  'type',
  '-type',
] as const;

export type RequestSortKey = (typeof REQUEST_SORT_KEYS)[number];

export const requestListQuerySchema = z.strictObject({
  box: z.enum(REQUEST_BOXES).default('inbox'),
  status: z.enum(REQUEST_STATUSES).optional(),
  type: z.enum(REQUEST_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(REQUEST_SORT_KEYS).optional(),
});

export type RequestListQuery = z.infer<typeof requestListQuerySchema>;

export const approveRequestBodySchema = z.strictObject({
  version: positiveIntIdSchema,
  remarks: z.string().trim().max(2000).optional(),
});

export type ApproveRequestBody = z.infer<typeof approveRequestBodySchema>;

export const rejectRequestBodySchema = z.strictObject({
  version: positiveIntIdSchema,
  remarks: z.string().max(2000).optional(),
});

export type RejectRequestBody = z.infer<typeof rejectRequestBodySchema>;

export const notificationsQuerySchema = z.strictObject({
  unread: booleanQuerySchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export interface RequestListItemDto {
  id: number;
  type: (typeof REQUEST_TYPES)[number];
  status: (typeof REQUEST_STATUSES)[number];
  reason: string | null;
  version: number;
  createdAt: string;
  closedAt: string | null;
  requestedBy: number;
  requestedByName: string;
  document: {
    id: number;
    baseCode: string;
    state: (typeof DOCUMENT_STATES)[number];
    divisionCode: string;
    departmentCode: string;
    sectionCode: string;
    categoryCode: string;
  };
  revision: {
    id: number;
    documentCode: string;
    title: string;
    status: (typeof REVISION_STATUSES)[number];
  };
}

export interface RequestDetailDto extends RequestListItemDto {
  documentDivisionName: string;
  documentDepartmentName: string;
  documentSectionName: string;
  file: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  };
  actions: ApprovalActionDto[];
  canAct: boolean;
}

export interface ApproveRequestResponseDto {
  requestId: number;
  status: (typeof REQUEST_STATUSES)[number];
  version: number;
  document: {
    id: number;
    state: (typeof DOCUMENT_STATES)[number];
    currentRevisionId: number | null;
  };
}

export interface RejectRequestResponseDto {
  requestId: number;
  status: (typeof REQUEST_STATUSES)[number];
  version: number;
  revision: {
    id: number;
    status: (typeof REVISION_STATUSES)[number];
  };
}

export interface NotificationDto {
  id: number;
  requestId: number | null;
  type: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsListResponseDto {
  data: NotificationDto[];
  page: number;
  pageSize: number;
  total: number;
  unreadCount: number;
}

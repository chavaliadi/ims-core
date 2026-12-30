import { z } from 'zod';
import {
  APPROVAL_ACTION_LEVELS,
  APPROVAL_DECISIONS,
  DOCUMENT_LIST_FILTER_STATUSES,
  DOCUMENT_STATES,
  FILE_DISPOSITIONS,
  REQUEST_STATUSES,
  REQUEST_TYPES,
  REVISION_STATUSES,
} from './enums.js';
import { nonEmptyTrimmedString, positiveIntIdSchema } from './common.schema.js';

export const DOCUMENT_SORT_KEYS = [
  'createdAt',
  '-createdAt',
  'title',
  '-title',
  'documentCode',
  '-documentCode',
  'effectiveDate',
  '-effectiveDate',
] as const;

export type DocumentSortKey = (typeof DOCUMENT_SORT_KEYS)[number];

export const documentListQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(DOCUMENT_SORT_KEYS).optional(),
  documentId: z.string().trim().max(120).optional(),
  q: z.string().trim().max(200).optional(),
  status: z.enum(DOCUMENT_LIST_FILTER_STATUSES).default('PUBLISHED'),
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
  sectionId: positiveIntIdSchema.optional(),
  categoryId: positiveIntIdSchema.optional(),
});

export type DocumentListQuery = z.infer<typeof documentListQuerySchema>;

export const createDocumentBodySchema = z.strictObject({
  title: nonEmptyTrimmedString(300),
  sectionId: positiveIntIdSchema,
  standardId: positiveIntIdSchema,
  categoryId: positiveIntIdSchema,
});

export type CreateDocumentBody = z.infer<typeof createDocumentBodySchema>;

export const editRevisionParamsSchema = z.strictObject({
  id: positiveIntIdSchema,
  revId: positiveIntIdSchema,
});

export type EditRevisionParams = z.infer<typeof editRevisionParamsSchema>;

export const editRevisionBodySchema = z.strictObject({
  title: nonEmptyTrimmedString(300).optional(),
  version: positiveIntIdSchema,
});

export type EditRevisionBody = z.infer<typeof editRevisionBodySchema>;

export const submitDocumentBodySchema = z.strictObject({
  revisionId: positiveIntIdSchema,
  version: positiveIntIdSchema,
});

export type SubmitDocumentBody = z.infer<typeof submitDocumentBodySchema>;

export const createAmendmentBodySchema = z.strictObject({
  title: nonEmptyTrimmedString(300),
  reason: nonEmptyTrimmedString(2000),
});

export type CreateAmendmentBody = z.infer<typeof createAmendmentBodySchema>;

export const createDeletionRequestBodySchema = z.strictObject({
  reason: z.string().max(2000).optional(),
});

export type CreateDeletionRequestBody = z.infer<typeof createDeletionRequestBodySchema>;

export const fileDownloadQuerySchema = z.strictObject({
  disposition: z.enum(FILE_DISPOSITIONS).optional(),
});

export type FileDownloadQuery = z.infer<typeof fileDownloadQuerySchema>;

export interface RevisionSummaryDto {
  id: number;
  documentId: number;
  issueNo: number;
  revisionNo: number;
  documentCode: string;
  title: string;
  changeSummary: string | null;
  status: (typeof REVISION_STATUSES)[number];
  effectiveDate: string | null;
  version: number;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  file: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  };
}

export interface ApprovalActionDto {
  id: number;
  requestId: number;
  level: (typeof APPROVAL_ACTION_LEVELS)[number];
  decision: (typeof APPROVAL_DECISIONS)[number];
  actorId: number;
  actorName: string;
  remarks: string | null;
  createdAt: string;
}

export interface DocumentRequestHistoryDto {
  id: number;
  type: (typeof REQUEST_TYPES)[number];
  revisionId: number;
  status: (typeof REQUEST_STATUSES)[number];
  reason: string | null;
  requestedBy: number;
  requestedByName: string;
  createdAt: string;
  closedAt: string | null;
  version: number;
  actions: ApprovalActionDto[];
}

export interface DocumentListItemDto {
  id: number;
  baseCode: string;
  state: (typeof DOCUMENT_STATES)[number];
  divisionId: number;
  divisionCode: string;
  divisionName: string;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  sectionId: number;
  sectionCode: string;
  sectionName: string;
  standardId: number;
  standardCode: string;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  docNo: number;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  deletedAt: string | null;
  revision: {
    id: number;
    documentCode: string;
    title: string;
    issueNo: number;
    revisionNo: number;
    status: (typeof REVISION_STATUSES)[number];
    effectiveDate: string | null;
    version: number;
    mimeType: string;
    originalName: string;
  };
  openRequest: {
    id: number;
    type: (typeof REQUEST_TYPES)[number];
    status: (typeof REQUEST_STATUSES)[number];
  } | null;
  lastApprovals: Array<{
    level: (typeof APPROVAL_ACTION_LEVELS)[number];
    decision: (typeof APPROVAL_DECISIONS)[number];
    actorName: string;
    createdAt: string;
  }>;
}

export interface DocumentDetailDto {
  id: number;
  baseCode: string;
  state: (typeof DOCUMENT_STATES)[number];
  currentRevisionId: number | null;
  division: { id: number; code: string; name: string };
  department: { id: number; code: string; name: string };
  section: { id: number; code: string; name: string };
  standard: { id: number; code: string; name: string };
  category: { id: number; code: string; name: string };
  docNo: number;
  createdBy: number;
  createdByName: string;
  createdAt: string;
  deletedAt: string | null;
  revisions: RevisionSummaryDto[];
  requests: DocumentRequestHistoryDto[];
  openRequestId: number | null;
  canEditDraft: boolean;
  canSubmitDraft: boolean;
  canRequestAmendment: boolean;
  canRequestDeletion: boolean;
}

export interface UploadDocumentResponseDto {
  id: number;
  baseCode: string;
  state: (typeof DOCUMENT_STATES)[number];
  revision: {
    id: number;
    documentCode: string;
    status: (typeof REVISION_STATUSES)[number];
    version: number;
  };
}

export interface CreateAmendmentResponseDto {
  documentId: number;
  revision: {
    id: number;
    documentCode: string;
    issueNo: number;
    revisionNo: number;
    status: (typeof REVISION_STATUSES)[number];
    version: number;
  };
}

export interface SubmitDocumentResponseDto {
  requestId: number;
  type: (typeof REQUEST_TYPES)[number];
  status: (typeof REQUEST_STATUSES)[number];
  version: number;
}

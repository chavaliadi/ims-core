import { z } from 'zod';
import {
  REPORT_FORMATS,
  REPORT_TYPES,
  REQUEST_STATUSES,
  REQUEST_TYPES,
} from './enums.js';
import { positiveIntIdSchema } from './common.schema.js';

export const REPORT_SORT_KEYS = [
  'createdAt',
  '-createdAt',
  'documentCode',
  '-documentCode',
  'title',
  '-title',
  'effectiveDate',
  '-effectiveDate',
  'deletedAt',
  '-deletedAt',
] as const;

export const reportParamsSchema = z.strictObject({
  type: z.enum(REPORT_TYPES),
});

export type ReportParams = z.infer<typeof reportParamsSchema>;

export const reportQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(REPORT_SORT_KEYS).optional(),
  format: z.enum(REPORT_FORMATS).default('json'),
  documentId: z.string().trim().max(120).optional(),
  q: z.string().trim().max(200).optional(),
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
  sectionId: positiveIntIdSchema.optional(),
  categoryId: positiveIntIdSchema.optional(),
  standardId: positiveIntIdSchema.optional(),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;

export interface ApprovedReportRowDto {
  documentId: number;
  revisionId: number;
  mimeType: string;
  docNo: number;
  documentCode: string;
  title: string;
  divisionCode: string;
  divisionName: string;
  departmentName: string;
  sectionName: string;
  standardCode: string;
  categoryName: string;
  effectiveDate: string | null;
  approvedAt: string | null;
}

export interface PendingReportRowDto {
  requestId: number;
  documentId: number;
  revisionId: number;
  mimeType: string;
  docNo: number;
  documentCode: string;
  title: string;
  requestType: (typeof REQUEST_TYPES)[number];
  status: (typeof REQUEST_STATUSES)[number];
  divisionCode: string;
  divisionName: string;
  departmentName: string;
  sectionName: string;
  categoryName: string;
  requestedByName: string;
  createdAt: string;
}

export interface DeletedReportRowDto {
  documentId: number;
  revisionId: number;
  mimeType: string;
  docNo: number;
  documentCode: string;
  title: string;
  divisionCode: string;
  divisionName: string;
  departmentName: string;
  sectionName: string;
  standardCode: string;
  categoryName: string;
  deletedAt: string | null;
  reason: string | null;
}

export type ReportRowDto = ApprovedReportRowDto | PendingReportRowDto | DeletedReportRowDto;

export interface DashboardCountPair {
  ownDivision: number;
  total: number;
}

export interface PyramidBucketDto {
  level: number;
  label: string;
  count: number;
}

export interface DashboardSummaryDto {
  approved: DashboardCountPair;
  underReview: DashboardCountPair;
  rejected: DashboardCountPair;
  deleted: DashboardCountPair;
  pyramid: PyramidBucketDto[];
}

export interface PlantMarkerDto {
  id: number;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  publishedCount: number;
  underReviewCount: number;
}

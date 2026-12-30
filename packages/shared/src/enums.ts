export const ROLES = ['USER', 'HOD', 'MR', 'IMS_ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const APPROVER_LEVELS = ['HOD', 'MR'] as const;
export type ApproverLevel = (typeof APPROVER_LEVELS)[number];

export const APPROVAL_ACTION_LEVELS = ['HOD', 'MR', 'IMS_ADMIN'] as const;
export type ApprovalActionLevel = (typeof APPROVAL_ACTION_LEVELS)[number];

export const DOCUMENT_STATES = ['UNPUBLISHED', 'PUBLISHED', 'DELETED'] as const;
export type DocumentState = (typeof DOCUMENT_STATES)[number];

export const REVISION_STATUSES = [
  'DRAFT',
  'IN_REVIEW',
  'REJECTED',
  'APPROVED',
  'SUPERSEDED',
] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export const REQUEST_TYPES = ['NEW', 'AMENDMENT', 'DELETION'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = [
  'PENDING_HOD',
  'PENDING_MR',
  'PENDING_IMS',
  'APPROVED',
  'REJECTED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const OPEN_REQUEST_STATUSES = ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'] as const;
export type OpenRequestStatus = (typeof OPEN_REQUEST_STATUSES)[number];

export const APPROVAL_DECISIONS = ['APPROVE', 'REJECT'] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

export const DOCUMENT_LIST_STATUSES = [
  'PUBLISHED',
  'DRAFT',
  'UNDER_REVIEW',
  'REJECTED',
  'DELETED',
] as const;
export type DocumentListStatus = (typeof DOCUMENT_LIST_STATUSES)[number];

export const DOCUMENT_LIST_FILTER_STATUSES = ['ALL', ...DOCUMENT_LIST_STATUSES] as const;
export type DocumentListFilterStatus = (typeof DOCUMENT_LIST_FILTER_STATUSES)[number];

export const REPORT_TYPES = ['approved', 'pending', 'deleted'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_FORMATS = ['json', 'xlsx'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const FILE_DISPOSITIONS = ['inline', 'attachment'] as const;
export type FileDisposition = (typeof FILE_DISPOSITIONS)[number];

export const REQUEST_BOXES = ['inbox', 'mine'] as const;
export type RequestBox = (typeof REQUEST_BOXES)[number];

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ALLOWED_FILE_EXTENSIONS = ['.pdf', '.docx', '.xlsx'] as const;

export const PYRAMID_LEVELS = [1, 2, 3, 4, 5] as const;
export type PyramidLevel = (typeof PYRAMID_LEVELS)[number];

export const PYRAMID_LEVEL_LABELS: Record<PyramidLevel, string> = {
  1: 'Apex Manual',
  2: 'Policies',
  3: 'Procedures',
  4: 'Work Instructions & Operational Control Procedures',
  5: 'Formats & Records',
};

export const ROLE_LABELS: Record<Role, string> = {
  USER: 'User',
  HOD: 'HOD',
  MR: 'MR (Unit Head)',
  IMS_ADMIN: 'IMS Admin',
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING_HOD: 'Pending HOD',
  PENDING_MR: 'Pending MR',
  PENDING_IMS: 'Pending IMS Admin',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

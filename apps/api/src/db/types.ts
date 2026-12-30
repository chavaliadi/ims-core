import type { ColumnType, Generated } from 'kysely';
import type {
  ApprovalActionLevel,
  ApprovalDecision,
  ApproverLevel,
  DocumentState,
  RequestStatus,
  RequestType,
  RevisionStatus,
  Role,
} from '@ims/shared';

type Int8Column = ColumnType<string, number | string, number | string>;
type NullableInt8Column = ColumnType<string | null, number | string | null, number | string | null>;
type NumericColumn = ColumnType<string | null, number | string | null, number | string | null>;
type TimestampColumn = ColumnType<Date, Date | string | undefined, never>;
type NullableTimestampColumn = ColumnType<Date | null, Date | string | null, Date | string | null>;
type DateStringColumn = ColumnType<string | null, string | null, string | null>;

export interface UsersTable {
  id: Generated<string>;
  sso_subject: string | null;
  email: string;
  full_name: string;
  employee_code: string | null;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface UserRolesTable {
  user_id: Int8Column;
  role: Role;
  created_at: TimestampColumn;
}

export interface DivisionsTable {
  id: Generated<string>;
  code: string;
  name: string;
  latitude: NumericColumn;
  longitude: NumericColumn;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface DepartmentsTable {
  id: Generated<string>;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface SectionsTable {
  id: Generated<string>;
  division_id: Int8Column;
  department_id: Int8Column;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface StandardsTable {
  id: Generated<string>;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface CategoriesTable {
  id: Generated<string>;
  code: string;
  name: string;
  pyramid_level: number | null;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface IsoClausesTable {
  id: Generated<string>;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface IsoClauseSectionsTable {
  id: Generated<string>;
  iso_clause_id: Int8Column;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface IsoClauseSubSectionsTable {
  id: Generated<string>;
  iso_clause_section_id: Int8Column;
  code: string;
  name: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface UserAssignmentsTable {
  id: Generated<string>;
  user_id: Int8Column;
  section_id: Int8Column;
  created_at: TimestampColumn;
}

export interface ApproverMappingsTable {
  id: Generated<string>;
  level: ApproverLevel;
  user_id: Int8Column;
  division_id: Int8Column;
  department_id: NullableInt8Column;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: TimestampColumn;
}

export interface FilesTable {
  id: Generated<string>;
  storage_key: string;
  original_name: string;
  mime_type: string;
  size_bytes: Int8Column;
  sha256: string;
  uploaded_by: Int8Column;
  created_at: TimestampColumn;
}

export interface DocumentsTable {
  id: Generated<string>;
  base_code: string;
  division_id: Int8Column;
  department_id: Int8Column;
  section_id: Int8Column;
  standard_id: Int8Column;
  category_id: Int8Column;
  doc_no: number;
  state: DocumentState;
  current_revision_id: NullableInt8Column;
  created_by: Int8Column;
  deleted_at: NullableTimestampColumn;
  created_at: TimestampColumn;
}

export interface DocumentRevisionsTable {
  id: Generated<string>;
  document_id: Int8Column;
  issue_no: number;
  revision_no: number;
  document_code: string;
  title: string;
  file_id: string;
  change_summary: string | null;
  status: RevisionStatus;
  effective_date: DateStringColumn;
  created_by: Int8Column;
  version: ColumnType<number, number | undefined, number>;
  created_at: TimestampColumn;
}

export interface DocumentCountersTable {
  section_id: Int8Column;
  standard_id: Int8Column;
  category_id: Int8Column;
  last_no: number;
  created_at: TimestampColumn;
}

export interface ApprovalRequestsTable {
  id: Generated<string>;
  type: RequestType;
  document_id: Int8Column;
  revision_id: Int8Column;
  file_id: string;
  status: RequestStatus;
  reason: string | null;
  requested_by: Int8Column;
  closed_at: NullableTimestampColumn;
  version: ColumnType<number, number | undefined, number>;
  created_at: TimestampColumn;
}

export interface ApprovalActionsTable {
  id: Generated<string>;
  request_id: Int8Column;
  level: ApprovalActionLevel;
  decision: ApprovalDecision;
  actor_id: Int8Column;
  remarks: string | null;
  created_at: TimestampColumn;
}

export interface NotificationsTable {
  id: Generated<string>;
  user_id: Int8Column;
  request_id: NullableInt8Column;
  type: string;
  message: string;
  read_at: NullableTimestampColumn;
  created_at: TimestampColumn;
}

export interface AuditLogsTable {
  id: Generated<string>;
  actor_id: NullableInt8Column;
  action: string;
  entity_type: string;
  entity_id: string;
  before: unknown | null;
  after: unknown | null;
  ip: string | null;
  request_id: string | null;
  created_at: TimestampColumn;
}

export interface IdempotencyKeysTable {
  user_id: Int8Column;
  key: string;
  endpoint: string;
  request_hash: string;
  status_code: number | null;
  response: unknown | null;
  created_at: TimestampColumn;
}

export interface SessionTable {
  sid: string;
  sess: unknown;
  expire: Date;
  created_at: TimestampColumn;
}

export interface Database {
  users: UsersTable;
  user_roles: UserRolesTable;
  divisions: DivisionsTable;
  departments: DepartmentsTable;
  sections: SectionsTable;
  standards: StandardsTable;
  categories: CategoriesTable;
  iso_clauses: IsoClausesTable;
  iso_clause_sections: IsoClauseSectionsTable;
  iso_clause_sub_sections: IsoClauseSubSectionsTable;
  user_assignments: UserAssignmentsTable;
  approver_mappings: ApproverMappingsTable;
  files: FilesTable;
  documents: DocumentsTable;
  document_revisions: DocumentRevisionsTable;
  document_counters: DocumentCountersTable;
  approval_requests: ApprovalRequestsTable;
  approval_actions: ApprovalActionsTable;
  notifications: NotificationsTable;
  audit_logs: AuditLogsTable;
  idempotency_keys: IdempotencyKeysTable;
  session: SessionTable;
}

export interface StatusBadgeProps {
  status: string;
}

const LABEL_MAP: Record<string, { label: string; tone: string }> = {
  PUBLISHED: { label: 'Published', tone: 'success' },
  APPROVED: { label: 'Approved', tone: 'success' },
  APPROVE: { label: 'Approved', tone: 'success' },
  ACTIVE: { label: 'Active', tone: 'success' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
  UNPUBLISHED: { label: 'Unpublished', tone: 'neutral' },
  SUPERSEDED: { label: 'Superseded', tone: 'neutral' },
  INACTIVE: { label: 'Inactive', tone: 'neutral' },
  IN_REVIEW: { label: 'In Review', tone: 'warning' },
  UNDER_REVIEW: { label: 'Under Review', tone: 'warning' },
  PENDING_HOD: { label: 'Pending HOD', tone: 'warning' },
  PENDING_MR: { label: 'Pending MR', tone: 'warning' },
  PENDING_IMS: { label: 'Pending IMS Admin', tone: 'warning' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  REJECT: { label: 'Rejected', tone: 'danger' },
  DELETED: { label: 'Deleted', tone: 'danger' },
  NEW: { label: 'New', tone: 'info' },
  AMENDMENT: { label: 'Amendment', tone: 'info' },
  DELETION: { label: 'Deletion', tone: 'danger' },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const mapped = LABEL_MAP[status] ?? { label: status.replaceAll('_', ' '), tone: 'neutral' };
  return <span className={`badge badge-${mapped.tone}`}>{mapped.label}</span>;
}

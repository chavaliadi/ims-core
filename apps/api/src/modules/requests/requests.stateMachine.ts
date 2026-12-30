import type {
  ApprovalActionLevel,
  ApprovalDecision,
  RequestStatus,
} from '@ims/shared';

export interface TransitionResult {
  level: ApprovalActionLevel;
  nextStatus: RequestStatus;
  isFinal: boolean;
}

const APPROVAL_NEXT: Record<string, TransitionResult> = {
  PENDING_HOD: { level: 'HOD', nextStatus: 'PENDING_MR', isFinal: false },
  PENDING_MR: { level: 'MR', nextStatus: 'PENDING_IMS', isFinal: false },
  PENDING_IMS: { level: 'IMS_ADMIN', nextStatus: 'APPROVED', isFinal: true },
};

const LEVEL_FOR_STATUS: Record<string, ApprovalActionLevel> = {
  PENDING_HOD: 'HOD',
  PENDING_MR: 'MR',
  PENDING_IMS: 'IMS_ADMIN',
};

export function isPendingStatus(status: RequestStatus): boolean {
  return status === 'PENDING_HOD' || status === 'PENDING_MR' || status === 'PENDING_IMS';
}

export function getRequiredLevelForStatus(status: RequestStatus): ApprovalActionLevel | null {
  return LEVEL_FOR_STATUS[status] ?? null;
}

export function computeTransition(
  currentStatus: RequestStatus,
  decision: ApprovalDecision,
): TransitionResult | null {
  if (!isPendingStatus(currentStatus)) {
    return null;
  }

  const level = LEVEL_FOR_STATUS[currentStatus] as ApprovalActionLevel;
  if (decision === 'REJECT') {
    return { level, nextStatus: 'REJECTED', isFinal: true };
  }

  return APPROVAL_NEXT[currentStatus] ?? null;
}

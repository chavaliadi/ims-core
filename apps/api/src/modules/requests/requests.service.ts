import type { Kysely, Transaction } from 'kysely';
import type {
  ApproveRequestBody,
  ApproveRequestResponseDto,
  CurrentUser,
  PaginatedResponse,
  RejectRequestBody,
  RejectRequestResponseDto,
  RequestDetailDto,
  RequestListItemDto,
  RequestListQuery,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import { normalizeFreeText, todayInIST, toNum } from '../../lib/pagination.js';
import {
  canSeeUnpublishedOrg,
  isImsAdmin,
  isMappedHod,
  isMappedMr,
} from '../../lib/visibility.js';
import type { ApproverMappingsRepository } from '../approver-mappings/approver-mappings.repository.js';
import type { NotificationsRepository } from '../notifications/notifications.repository.js';
import type { RequestMeta } from '../documents/documents.service.js';
import {
  computeTransition,
  getRequiredLevelForStatus,
  isPendingStatus,
} from './requests.stateMachine.js';
import type { RequestsRepository } from './requests.repository.js';

export class RequestsService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: RequestsRepository,
    private readonly approverRepo: ApproverMappingsRepository,
    private readonly notificationsRepo: NotificationsRepository,
  ) {}

  async list(
    user: CurrentUser,
    query: RequestListQuery,
  ): Promise<PaginatedResponse<RequestListItemDto>> {
    const res = await this.repo.listRequests(this.db, user, query);
    return {
      data: res.items,
      page: query.page,
      pageSize: query.pageSize,
      total: res.total,
    };
  }

  private canActOnStatus(
    user: CurrentUser,
    status: RequestDetailDto['status'],
    requestedBy: number,
    divisionId: number,
    departmentId: number,
  ): boolean {
    if (requestedBy === user.id) return false;
    const required = getRequiredLevelForStatus(status);
    if (!required) return false;
    if (required === 'HOD') return isMappedHod(user, divisionId, departmentId);
    if (required === 'MR') return isMappedMr(user, divisionId);
    return isImsAdmin(user);
  }

  async getDetail(user: CurrentUser, requestId: number): Promise<RequestDetailDto> {
    const loaded = await this.repo.loadRequestDetail(this.db, requestId);
    if (!loaded) {
      throw new AppError(404, 'NOT_FOUND', 'Request not found.');
    }

    const { row, actions } = loaded;
    const divisionId = toNum(row.division_id);
    const departmentId = toNum(row.department_id);
    const requestedBy = toNum(row.requested_by);

    if (!canSeeUnpublishedOrg(user, requestedBy, divisionId, departmentId)) {
      throw new AppError(404, 'NOT_FOUND', 'Request not found.');
    }

    return {
      id: toNum(row.id),
      type: row.type,
      status: row.status,
      reason: row.reason,
      version: row.version,
      createdAt: row.created_at.toISOString(),
      closedAt: row.closed_at ? row.closed_at.toISOString() : null,
      requestedBy,
      requestedByName: row.requested_by_name,
      document: {
        id: toNum(row.doc_id),
        baseCode: row.doc_base_code,
        state: row.doc_state,
        divisionCode: row.division_code,
        departmentCode: row.department_code,
        sectionCode: row.section_code,
        categoryCode: row.category_code,
      },
      revision: {
        id: toNum(row.rev_id),
        documentCode: row.rev_code,
        title: row.rev_title,
        status: row.rev_status,
      },
      documentDivisionName: row.division_name,
      documentDepartmentName: row.department_name,
      documentSectionName: row.section_name,
      file: {
        id: row.file_id,
        originalName: row.file_original_name,
        mimeType: row.file_mime_type,
        sizeBytes: toNum(row.file_size_bytes),
      },
      actions,
      canAct: this.canActOnStatus(user, row.status, requestedBy, divisionId, departmentId),
    };
  }

  private async verifyDecisionAuthority(
    tx: Transaction<Database>,
    user: CurrentUser,
    level: 'HOD' | 'MR' | 'IMS_ADMIN',
    divisionId: number,
    departmentId: number,
    requestedBy: number,
  ): Promise<void> {
    if (requestedBy === user.id) {
      throw new AppError(
        403,
        'SELF_APPROVAL_NOT_ALLOWED',
        'You cannot approve or reject your own request.',
      );
    }

    if (level === 'IMS_ADMIN') {
      if (!isImsAdmin(user)) {
        throw new AppError(403, 'FORBIDDEN', 'Only an IMS Admin can act at this stage.');
      }
      const stillAdmin = await this.approverRepo.isActiveImsAdmin(tx, user.id);
      if (!stillAdmin) {
        throw new AppError(403, 'FORBIDDEN', 'Only an active IMS Admin can act at this stage.');
      }
      return;
    }

    if (!user.roles.includes(level)) {
      throw new AppError(403, 'FORBIDDEN', `Only a mapped ${level} can act at this stage.`);
    }

    const mapped = await this.approverRepo.isUserMapped(
      tx,
      user.id,
      level,
      divisionId,
      level === 'HOD' ? departmentId : null,
    );
    if (!mapped) {
      throw new AppError(
        403,
        'APPROVER_NOT_MAPPED',
        `You are not mapped as an active ${level} for this document.`,
      );
    }
  }

  async approve(
    user: CurrentUser,
    requestId: number,
    input: ApproveRequestBody,
    meta: RequestMeta,
  ): Promise<ApproveRequestResponseDto> {
    return this.db.transaction().execute(async (tx) => {
      const reqRow = await this.repo.lockRequestForDecision(tx, requestId);
      if (!reqRow) {
        throw new AppError(404, 'NOT_FOUND', 'Request not found.');
      }

      const docRow = await this.repo.lockDocumentForDecision(tx, toNum(reqRow.document_id));
      if (!docRow) {
        throw new AppError(404, 'NOT_FOUND', 'Document not found.');
      }

      const divisionId = toNum(docRow.division_id);
      const departmentId = toNum(docRow.department_id);
      const requestedBy = toNum(reqRow.requested_by);
      const docId = toNum(docRow.id);
      const revId = toNum(reqRow.revision_id);

      const hasOrgVisibility = canSeeUnpublishedOrg(user, requestedBy, divisionId, departmentId);
      if (!hasOrgVisibility) {
        throw new AppError(404, 'NOT_FOUND', 'Request not found.');
      }

      // Concurrent/stale check: authorized viewers sending a stale version or acting on a terminal request receive 409.
      if (!isPendingStatus(reqRow.status) || reqRow.version !== input.version) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This request was already updated. Reload and try again.',
          [{ currentStatus: reqRow.status, currentVersion: reqRow.version }],
        );
      }

      const transition = computeTransition(reqRow.status, 'APPROVE');
      if (!transition) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'This request cannot be approved in its current state.',
        );
      }

      await this.verifyDecisionAuthority(
        tx,
        user,
        transition.level,
        divisionId,
        departmentId,
        requestedBy,
      );

      const updatedReq = await this.repo.transitionRequestStatus(
        tx,
        requestId,
        reqRow.status,
        input.version,
        transition.nextStatus,
        transition.isFinal ? new Date() : null,
      );
      if (!updatedReq) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This request was already updated. Reload and try again.',
        );
      }

      await this.repo.insertAction(tx, {
        requestId,
        level: transition.level,
        decision: 'APPROVE',
        actorId: user.id,
        remarks: input.remarks && input.remarks.length > 0 ? input.remarks : null,
      });

      const revBrief = await this.repo.getRevisionBrief(tx, revId);
      const label = revBrief ? `${revBrief.document_code} (${revBrief.title})` : `Document #${docId}`;

      let nextState = docRow.state;
      let nextCurrentRevisionId =
        docRow.current_revision_id === null ? null : toNum(docRow.current_revision_id);

      if (transition.isFinal) {
        if (reqRow.type === 'NEW' || reqRow.type === 'AMENDMENT') {
          if (docRow.current_revision_id !== null) {
            await this.repo.supersedeRevision(tx, toNum(docRow.current_revision_id));
          }
          await this.repo.approveRevision(tx, revId, todayInIST());
          await this.repo.publishDocument(tx, docId, revId);
          nextState = 'PUBLISHED';
          nextCurrentRevisionId = revId;
        } else {
          await this.repo.softDeleteDocument(tx, docId);
          nextState = 'DELETED';
        }

        await this.notificationsRepo.createMany(tx, [
          {
            userId: requestedBy,
            requestId,
            type: reqRow.type === 'DELETION' ? 'DOCUMENT_DELETED' : 'REQUEST_APPROVED',
            message:
              reqRow.type === 'DELETION'
                ? `Deletion request approved for ${label}.`
                : `Your ${reqRow.type.toLowerCase()} request for ${label} has been published.`,
          },
        ]);
      } else {
        const nextLevel = getRequiredLevelForStatus(transition.nextStatus);
        if (nextLevel) {
          const recipients = await this.approverRepo.listActiveApproverIdsForLevel(
            tx,
            nextLevel,
            divisionId,
            departmentId,
            requestedBy,
          );
          await this.notificationsRepo.createMany(
            tx,
            recipients.map((recipientId) => ({
              userId: recipientId,
              requestId,
              type: 'APPROVAL_PENDING',
              message: `${reqRow.type} request for ${label} is awaiting ${nextLevel} approval.`,
            })),
          );
        }
      }

      await writeAuditLog(tx, {
        actorId: user.id,
        action: transition.isFinal ? 'REQUEST_APPROVED_FINAL' : 'REQUEST_APPROVED',
        entityType: 'approval_request',
        entityId: requestId,
        before: { status: reqRow.status, version: reqRow.version },
        after: {
          status: updatedReq.status,
          version: updatedReq.version,
          level: transition.level,
          documentState: nextState,
          currentRevisionId: nextCurrentRevisionId,
          remarks: input.remarks ?? null,
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return {
        requestId,
        status: updatedReq.status,
        version: updatedReq.version,
        document: {
          id: docId,
          state: nextState,
          currentRevisionId: nextCurrentRevisionId,
        },
      };
    });
  }

  async reject(
    user: CurrentUser,
    requestId: number,
    input: RejectRequestBody,
    meta: RequestMeta,
  ): Promise<RejectRequestResponseDto> {
    const remarks = normalizeFreeText(input.remarks);

    return this.db.transaction().execute(async (tx) => {
      const reqRow = await this.repo.lockRequestForDecision(tx, requestId);
      if (!reqRow) {
        throw new AppError(404, 'NOT_FOUND', 'Request not found.');
      }

      const docRow = await this.repo.lockDocumentForDecision(tx, toNum(reqRow.document_id));
      if (!docRow) {
        throw new AppError(404, 'NOT_FOUND', 'Document not found.');
      }

      const divisionId = toNum(docRow.division_id);
      const departmentId = toNum(docRow.department_id);
      const requestedBy = toNum(reqRow.requested_by);
      const revId = toNum(reqRow.revision_id);

      const hasOrgVisibility = canSeeUnpublishedOrg(user, requestedBy, divisionId, departmentId);
      if (!hasOrgVisibility) {
        throw new AppError(404, 'NOT_FOUND', 'Request not found.');
      }

      if (!isPendingStatus(reqRow.status) || reqRow.version !== input.version) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This request was already updated. Reload and try again.',
          [{ currentStatus: reqRow.status, currentVersion: reqRow.version }],
        );
      }

      const transition = computeTransition(reqRow.status, 'REJECT');
      if (!transition) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'This request cannot be rejected in its current state.',
        );
      }

      await this.verifyDecisionAuthority(
        tx,
        user,
        transition.level,
        divisionId,
        departmentId,
        requestedBy,
      );

      if (remarks.length === 0) {
        throw new AppError(422, 'REMARKS_REQUIRED', 'Give a reason for rejection.');
      }

      const updatedReq = await this.repo.transitionRequestStatus(
        tx,
        requestId,
        reqRow.status,
        input.version,
        'REJECTED',
        new Date(),
      );
      if (!updatedReq) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This request was already updated. Reload and try again.',
        );
      }

      await this.repo.insertAction(tx, {
        requestId,
        level: transition.level,
        decision: 'REJECT',
        actorId: user.id,
        remarks,
      });

      let revisionStatus: RejectRequestResponseDto['revision']['status'];
      if (reqRow.type === 'NEW' || reqRow.type === 'AMENDMENT') {
        await this.repo.rejectRevision(tx, revId);
        revisionStatus = 'REJECTED';
      } else {
        const revBrief = await this.repo.getRevisionBrief(tx, revId);
        revisionStatus = revBrief?.status ?? 'APPROVED';
      }

      const revBrief = await this.repo.getRevisionBrief(tx, revId);
      const label = revBrief ? `${revBrief.document_code} (${revBrief.title})` : `Request #${requestId}`;

      await this.notificationsRepo.createMany(tx, [
        {
          userId: requestedBy,
          requestId,
          type: 'REQUEST_REJECTED',
          message: `Your ${reqRow.type.toLowerCase()} request for ${label} was rejected by ${transition.level}: ${remarks}`,
        },
      ]);

      await writeAuditLog(tx, {
        actorId: user.id,
        action: 'REQUEST_REJECTED',
        entityType: 'approval_request',
        entityId: requestId,
        before: { status: reqRow.status, version: reqRow.version },
        after: {
          status: 'REJECTED',
          version: updatedReq.version,
          level: transition.level,
          remarks,
          revisionStatus,
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return {
        requestId,
        status: updatedReq.status,
        version: updatedReq.version,
        revision: {
          id: revId,
          status: revisionStatus,
        },
      };
    });
  }
}

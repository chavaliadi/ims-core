import type { Readable } from 'node:stream';
import type { Kysely, Transaction } from 'kysely';
import type {
  CreateAmendmentBody,
  CreateAmendmentResponseDto,
  CreateDocumentBody,
  CurrentUser,
  DocumentDetailDto,
  DocumentListItemDto,
  DocumentListQuery,
  FileDisposition,
  PaginatedResponse,
  SubmitDocumentBody,
  SubmitDocumentResponseDto,
  UploadDocumentResponseDto,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import type { ValidatedUploadFile } from '../../middleware/upload.js';
import type { StorageService } from '../../storage/StorageService.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
  hashRequestPayload,
} from '../../lib/idempotency.js';
import { normalizeFreeText, toNum } from '../../lib/pagination.js';
import {
  canSeeUnpublishedOrg,
  isImsAdmin,
  isUserAssignedToSection,
} from '../../lib/visibility.js';
import type { ApproverMappingsRepository } from '../approver-mappings/approver-mappings.repository.js';
import type { NotificationsRepository } from '../notifications/notifications.repository.js';
import { buildBaseCode, buildDocumentCode } from './documents.code.js';
import type { DocumentsRepository } from './documents.repository.js';

export interface RequestMeta {
  ip?: string | null;
  requestId?: string | null;
}

export interface FileDownloadResult {
  stream: Readable;
  mimeType: string;
  originalName: string;
  sizeBytes: number;
  disposition: FileDisposition;
}

export class DocumentsService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: DocumentsRepository,
    private readonly approverRepo: ApproverMappingsRepository,
    private readonly notificationsRepo: NotificationsRepository,
    private readonly storage: StorageService,
  ) {}

  async list(
    user: CurrentUser,
    query: DocumentListQuery,
  ): Promise<PaginatedResponse<DocumentListItemDto>> {
    const res = await this.repo.listDocuments(this.db, user, query);
    return {
      data: res.items,
      page: query.page,
      pageSize: query.pageSize,
      total: res.total,
    };
  }

  async uploadNew(
    user: CurrentUser,
    input: CreateDocumentBody,
    file: ValidatedUploadFile,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<{ statusCode: number; body: UploadDocumentResponseDto }> {
    if (!isImsAdmin(user) && !isUserAssignedToSection(user, input.sectionId)) {
      throw new AppError(
        403,
        'SECTION_NOT_ASSIGNED',
        'You can upload only to your own section.',
      );
    }

    const requestHash = hashRequestPayload({
      title: input.title,
      sectionId: input.sectionId,
      standardId: input.standardId,
      categoryId: input.categoryId,
      fileSha256: file.sha256,
      fileSize: file.sizeBytes,
      fileName: file.originalName,
    });

    await this.storage.save({ key: file.storageKey, content: file.buffer });

    try {
      const outcome = await this.db.transaction().execute(async (tx) => {
        const claim = await claimIdempotencyKey<UploadDocumentResponseDto>(tx, {
          userId: user.id,
          key: idempotencyKey,
          endpoint: 'POST /documents',
          requestHash,
        });

        if (!claim.claimed) {
          return claim.replay;
        }

        const org = await this.repo.loadActiveOrgForUpload(
          tx,
          input.sectionId,
          input.standardId,
          input.categoryId,
        );
        if (!org) {
          throw new AppError(
            400,
            'VALIDATION_FAILED',
            'Section, standard, or category does not exist or is inactive.',
          );
        }

        const docNo = await this.repo.nextDocumentNumber(
          tx,
          input.sectionId,
          input.standardId,
          input.categoryId,
        );
        const baseCode = buildBaseCode({
          divisionCode: org.divisionCode,
          standardCode: org.standardCode,
          departmentCode: org.departmentCode,
          sectionCode: org.sectionCode,
          categoryCode: org.categoryCode,
          docNo,
        });
        const documentCode = buildDocumentCode(baseCode, 1, 1);

        const fileId = await this.repo.insertFile(tx, {
          storageKey: file.storageKey,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          sha256: file.sha256,
          uploadedBy: user.id,
        });

        const docId = await this.repo.insertDocument(tx, {
          baseCode,
          divisionId: org.divisionId,
          departmentId: org.departmentId,
          sectionId: input.sectionId,
          standardId: input.standardId,
          categoryId: input.categoryId,
          docNo,
          createdBy: user.id,
        });

        const revision = await this.repo.insertRevision(tx, {
          documentId: docId,
          issueNo: 1,
          revisionNo: 1,
          documentCode,
          title: input.title,
          fileId,
          changeSummary: null,
          status: 'DRAFT',
          createdBy: user.id,
        });

        const body: UploadDocumentResponseDto = {
          id: docId,
          baseCode,
          state: 'UNPUBLISHED',
          revision: {
            id: revision.id,
            documentCode,
            status: 'DRAFT',
            version: revision.version,
          },
        };

        await writeAuditLog(tx, {
          actorId: user.id,
          action: 'DOCUMENT_CREATED',
          entityType: 'document',
          entityId: docId,
          after: {
            baseCode,
            revisionId: revision.id,
            documentCode,
            title: input.title,
            fileId,
          },
          ip: meta.ip,
          requestId: meta.requestId,
        });

        await completeIdempotencyKey(tx, { userId: user.id, key: idempotencyKey }, 201, body);

        return { replayed: false, statusCode: 201, body };
      });

      if (outcome.replayed) {
        await this.storage.remove(file.storageKey);
      }

      return { statusCode: outcome.statusCode, body: outcome.body };
    } catch (error) {
      await this.storage.remove(file.storageKey);
      throw error;
    }
  }

  async getDetail(user: CurrentUser, docId: number): Promise<DocumentDetailDto> {
    const header = await this.repo.loadDocumentDetailHeader(this.db, docId);
    if (!header) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    const divisionId = toNum(header.division_id);
    const departmentId = toNum(header.department_id);
    const sectionId = toNum(header.section_id);
    const createdBy = toNum(header.created_by);

    if (
      header.state !== 'PUBLISHED' &&
      !canSeeUnpublishedOrg(user, createdBy, divisionId, departmentId)
    ) {
      throw new AppError(404, 'NOT_FOUND', 'Document not found.');
    }

    const { revisions, requests, openRequestId } = await this.repo.loadVisibleRevisionsAndRequests(
      this.db,
      docId,
      divisionId,
      departmentId,
      user,
    );

    const anyOpenReq = await this.repo.findOpenRequestForDocument(this.db, docId);
    const anyUnfinishedRev = await this.repo.findUnfinishedRevisionForDocument(this.db, docId);
    const editableRev = revisions.find(
      (r) => (r.status === 'DRAFT' || r.status === 'REJECTED') && r.createdBy === user.id,
    );
    const canManageSection = isImsAdmin(user) || isUserAssignedToSection(user, sectionId);

    return {
      id: toNum(header.id),
      baseCode: header.base_code,
      state: header.state,
      currentRevisionId:
        header.current_revision_id === null ? null : toNum(header.current_revision_id),
      division: {
        id: divisionId,
        code: header.division_code,
        name: header.division_name,
      },
      department: {
        id: departmentId,
        code: header.department_code,
        name: header.department_name,
      },
      section: {
        id: sectionId,
        code: header.section_code,
        name: header.section_name,
      },
      standard: {
        id: toNum(header.standard_id),
        code: header.standard_code,
        name: header.standard_name,
      },
      category: {
        id: toNum(header.category_id),
        code: header.category_code,
        name: header.category_name,
      },
      docNo: header.doc_no,
      createdBy,
      createdByName: header.created_by_name,
      createdAt: header.created_at.toISOString(),
      deletedAt: header.deleted_at ? header.deleted_at.toISOString() : null,
      revisions,
      requests,
      openRequestId,
      canEditDraft: Boolean(editableRev && !anyOpenReq && canManageSection),
      canSubmitDraft: Boolean(editableRev && !anyOpenReq && canManageSection),
      canRequestAmendment:
        header.state === 'PUBLISHED' && canManageSection && !anyOpenReq && !anyUnfinishedRev,
      canRequestDeletion:
        header.state === 'PUBLISHED' && canManageSection && !anyOpenReq && !anyUnfinishedRev,
    };
  }

  private throwOpenRequestConflict(
    user: CurrentUser,
    openReq: { id: string; requested_by: string },
    divisionId: number,
    departmentId: number,
  ): never {
    const canSeeOpen = canSeeUnpublishedOrg(user, toNum(openReq.requested_by), divisionId, departmentId);
    throw new AppError(
      409,
      'OPEN_REQUEST_EXISTS',
      'This document already has a request under review.',
      canSeeOpen ? [{ requestId: toNum(openReq.id) }] : [],
    );
  }

  async editRevision(
    user: CurrentUser,
    docId: number,
    revId: number,
    input: { title?: string; version: number },
    file: ValidatedUploadFile | undefined,
    meta: RequestMeta,
  ): Promise<{ id: number; title: string; version: number; fileId: string }> {
    if (file) {
      await this.storage.save({ key: file.storageKey, content: file.buffer });
    }

    try {
      return await this.db.transaction().execute(async (tx) => {
        const doc = await this.repo.findDocumentForUpdate(tx, docId);
        if (!doc) {
          throw new AppError(404, 'NOT_FOUND', 'Document not found.');
        }

        const rev = await this.repo.findRevisionForUpdate(tx, docId, revId);
        if (!rev || toNum(rev.created_by) !== user.id) {
          throw new AppError(404, 'NOT_FOUND', 'Revision not found.');
        }

        if (!isImsAdmin(user) && !isUserAssignedToSection(user, toNum(doc.section_id))) {
          throw new AppError(
            403,
            'SECTION_NOT_ASSIGNED',
            'You can edit only drafts in your own section.',
          );
        }

        if (doc.state === 'DELETED') {
          throw new AppError(
            409,
            'INVALID_STATE_TRANSITION',
            'Revisions on a deleted document cannot be edited.',
          );
        }

        const openReq = await this.repo.findOpenRequestForDocument(tx, docId);
        if (openReq) {
          this.throwOpenRequestConflict(
            user,
            openReq,
            toNum(doc.division_id),
            toNum(doc.department_id),
          );
        }

        if (rev.status !== 'DRAFT' && rev.status !== 'REJECTED') {
          throw new AppError(
            409,
            'INVALID_STATE_TRANSITION',
            'Only draft or rejected revisions can be edited.',
          );
        }

        if (rev.version !== input.version) {
          throw new AppError(
            409,
            'STALE_VERSION',
            'This revision was already updated. Reload and try again.',
            [{ currentStatus: rev.status, currentVersion: rev.version }],
          );
        }

        let nextFileId: string | undefined;
        if (file) {
          nextFileId = await this.repo.insertFile(tx, {
            storageKey: file.storageKey,
            originalName: file.originalName,
            mimeType: file.mimeType,
            sizeBytes: file.sizeBytes,
            sha256: file.sha256,
            uploadedBy: user.id,
          });
        }

        const updated = await this.repo.updateRevisionDraft(tx, revId, input.version, {
          title: input.title,
          fileId: nextFileId,
        });

        if (!updated) {
          throw new AppError(
            409,
            'STALE_VERSION',
            'This revision was already updated. Reload and try again.',
          );
        }

        await writeAuditLog(tx, {
          actorId: user.id,
          action: 'REVISION_UPDATED',
          entityType: 'document_revision',
          entityId: revId,
          before: { title: rev.title, fileId: rev.file_id, version: rev.version },
          after: { title: updated.title, fileId: updated.file_id, version: updated.version },
          ip: meta.ip,
          requestId: meta.requestId,
        });

        return {
          id: toNum(updated.id),
          title: updated.title,
          version: updated.version,
          fileId: updated.file_id,
        };
      });
    } catch (error) {
      if (file) {
        await this.storage.remove(file.storageKey);
      }
      throw error;
    }
  }

  private async ensureAllApproverLevelsMapped(
    tx: Transaction<Database>,
    divisionId: number,
    departmentId: number,
    requesterId: number,
  ): Promise<number[]> {
    const [hodIds, mrIds, adminIds] = await Promise.all([
      this.approverRepo.listActiveApproverIdsForLevel(
        tx,
        'HOD',
        divisionId,
        departmentId,
        requesterId,
      ),
      this.approverRepo.listActiveApproverIdsForLevel(
        tx,
        'MR',
        divisionId,
        departmentId,
        requesterId,
      ),
      this.approverRepo.listActiveApproverIdsForLevel(
        tx,
        'IMS_ADMIN',
        divisionId,
        departmentId,
        requesterId,
      ),
    ]);

    if (hodIds.length === 0) {
      throw new AppError(
        422,
        'NO_APPROVER_MAPPED',
        'No HOD is mapped for this department. Ask the IMS Admin.',
        [{ level: 'HOD' }],
      );
    }
    if (mrIds.length === 0) {
      throw new AppError(
        422,
        'NO_APPROVER_MAPPED',
        'No MR is mapped for this division. Ask the IMS Admin.',
        [{ level: 'MR' }],
      );
    }
    if (adminIds.length === 0) {
      throw new AppError(
        422,
        'NO_APPROVER_MAPPED',
        'No eligible IMS Admin is available to approve this request.',
        [{ level: 'IMS_ADMIN' }],
      );
    }

    return hodIds;
  }

  async submit(
    user: CurrentUser,
    docId: number,
    input: SubmitDocumentBody,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<{ statusCode: number; body: SubmitDocumentResponseDto }> {
    const requestHash = hashRequestPayload({
      docId,
      revisionId: input.revisionId,
      version: input.version,
    });

    const outcome = await this.db.transaction().execute(async (tx) => {
      const claim = await claimIdempotencyKey<SubmitDocumentResponseDto>(tx, {
        userId: user.id,
        key: idempotencyKey,
        endpoint: `POST /documents/${docId}/submit`,
        requestHash,
      });
      if (!claim.claimed) {
        return claim.replay;
      }

      const doc = await this.repo.findDocumentForUpdate(tx, docId);
      if (!doc) {
        throw new AppError(404, 'NOT_FOUND', 'Document not found.');
      }

      const rev = await this.repo.findRevisionForUpdate(tx, docId, input.revisionId);
      if (!rev || toNum(rev.created_by) !== user.id) {
        throw new AppError(404, 'NOT_FOUND', 'Revision not found.');
      }

      if (!isImsAdmin(user) && !isUserAssignedToSection(user, toNum(doc.section_id))) {
        throw new AppError(
          403,
          'SECTION_NOT_ASSIGNED',
          'You can submit only drafts in your own section.',
        );
      }

      if (doc.state === 'DELETED') {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'Deleted documents cannot be resubmitted.',
        );
      }

      const openReq = await this.repo.findOpenRequestForDocument(tx, docId);
      if (openReq) {
        this.throwOpenRequestConflict(
          user,
          openReq,
          toNum(doc.division_id),
          toNum(doc.department_id),
        );
      }

      if (rev.status !== 'DRAFT' && rev.status !== 'REJECTED') {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'Only draft or rejected revisions can be submitted.',
        );
      }

      if (rev.version !== input.version) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This revision was already updated. Reload and try again.',
          [{ currentStatus: rev.status, currentVersion: rev.version }],
        );
      }

      const divisionId = toNum(doc.division_id);
      const departmentId = toNum(doc.department_id);
      const hodIds = await this.ensureAllApproverLevelsMapped(
        tx,
        divisionId,
        departmentId,
        user.id,
      );

      const requestType = doc.state === 'PUBLISHED' ? 'AMENDMENT' : 'NEW';
      const reason = requestType === 'AMENDMENT' ? (rev.change_summary?.trim() ?? '') : null;
      if (requestType === 'AMENDMENT' && (!reason || reason.length === 0)) {
        throw new AppError(
          422,
          'REASON_REQUIRED',
          'A reason is required to submit an amendment.',
        );
      }

      const updated = await this.repo.setRevisionInReview(tx, input.revisionId, input.version);
      if (!updated) {
        throw new AppError(
          409,
          'STALE_VERSION',
          'This revision was already updated. Reload and try again.',
        );
      }

      const createdReq = await this.repo.insertApprovalRequest(tx, {
        type: requestType,
        documentId: docId,
        revisionId: input.revisionId,
        fileId: rev.file_id,
        reason,
        requestedBy: user.id,
      });

      await this.notificationsRepo.createMany(
        tx,
        hodIds.map((hodId) => ({
          userId: hodId,
          requestId: createdReq.id,
          type: 'APPROVAL_PENDING',
          message: `${requestType} request for ${rev.document_code} (${rev.title}) is awaiting HOD approval.`,
        })),
      );

      const body: SubmitDocumentResponseDto = {
        requestId: createdReq.id,
        type: requestType,
        status: createdReq.status,
        version: createdReq.version,
      };

      await writeAuditLog(tx, {
        actorId: user.id,
        action: 'DOCUMENT_SUBMITTED',
        entityType: 'approval_request',
        entityId: createdReq.id,
        after: {
          documentId: docId,
          revisionId: input.revisionId,
          documentCode: rev.document_code,
          type: requestType,
          status: 'PENDING_HOD',
        },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      await completeIdempotencyKey(tx, { userId: user.id, key: idempotencyKey }, 201, body);

      return { replayed: false, statusCode: 201, body };
    });

    return { statusCode: outcome.statusCode, body: outcome.body };
  }

  async createAmendment(
    user: CurrentUser,
    docId: number,
    input: CreateAmendmentBody,
    file: ValidatedUploadFile,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<{ statusCode: number; body: CreateAmendmentResponseDto }> {
    const requestHash = hashRequestPayload({
      docId,
      title: input.title,
      reason: input.reason,
      fileSha256: file.sha256,
      fileSize: file.sizeBytes,
      fileName: file.originalName,
    });

    await this.storage.save({ key: file.storageKey, content: file.buffer });

    try {
      const outcome = await this.db.transaction().execute(async (tx) => {
        const claim = await claimIdempotencyKey<CreateAmendmentResponseDto>(tx, {
          userId: user.id,
          key: idempotencyKey,
          endpoint: `POST /documents/${docId}/amendments`,
          requestHash,
        });
        if (!claim.claimed) {
          return claim.replay;
        }

        const doc = await this.repo.findDocumentForUpdate(tx, docId);
        if (!doc) {
          throw new AppError(404, 'NOT_FOUND', 'Document not found.');
        }

        const divisionId = toNum(doc.division_id);
        const departmentId = toNum(doc.department_id);
        const sectionId = toNum(doc.section_id);
        const createdBy = toNum(doc.created_by);

        if (
          doc.state !== 'PUBLISHED' &&
          !canSeeUnpublishedOrg(user, createdBy, divisionId, departmentId)
        ) {
          throw new AppError(404, 'NOT_FOUND', 'Document not found.');
        }

        if (doc.state !== 'PUBLISHED' || doc.current_revision_id === null) {
          throw new AppError(
            409,
            'INVALID_STATE_TRANSITION',
            'Only published documents can be amended.',
          );
        }

        if (!isImsAdmin(user) && !isUserAssignedToSection(user, sectionId)) {
          throw new AppError(
            403,
            'SECTION_NOT_ASSIGNED',
            'You can amend only documents in your own section.',
          );
        }

        const openReq = await this.repo.findOpenRequestForDocument(tx, docId);
        if (openReq) {
          this.throwOpenRequestConflict(user, openReq, divisionId, departmentId);
        }

        const unfinished = await this.repo.findUnfinishedRevisionForDocument(tx, docId);
        if (unfinished) {
          throw new AppError(
            409,
            'CONFLICT',
            'This document already has an unfinished draft or rejected revision.',
          );
        }

        const currentRev = await this.repo.findRevisionForUpdate(
          tx,
          docId,
          toNum(doc.current_revision_id),
        );
        if (!currentRev) {
          throw new AppError(500, 'INTERNAL', 'Current revision could not be loaded.');
        }

        const issueNo = currentRev.issue_no;
        const maxRevNo = await this.repo.maxRevisionNoForIssue(tx, docId, issueNo);
        const revisionNo = maxRevNo + 1;
        const documentCode = buildDocumentCode(doc.base_code, issueNo, revisionNo);

        const fileId = await this.repo.insertFile(tx, {
          storageKey: file.storageKey,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          sha256: file.sha256,
          uploadedBy: user.id,
        });

        const rev = await this.repo.insertRevision(tx, {
          documentId: docId,
          issueNo,
          revisionNo,
          documentCode,
          title: input.title,
          fileId,
          changeSummary: input.reason,
          status: 'DRAFT',
          createdBy: user.id,
        });

        const body: CreateAmendmentResponseDto = {
          documentId: docId,
          revision: {
            id: rev.id,
            documentCode,
            issueNo,
            revisionNo,
            status: 'DRAFT',
            version: rev.version,
          },
        };

        await writeAuditLog(tx, {
          actorId: user.id,
          action: 'AMENDMENT_DRAFT_CREATED',
          entityType: 'document_revision',
          entityId: rev.id,
          after: { documentId: docId, documentCode, reason: input.reason, fileId },
          ip: meta.ip,
          requestId: meta.requestId,
        });

        await completeIdempotencyKey(tx, { userId: user.id, key: idempotencyKey }, 201, body);

        return { replayed: false, statusCode: 201, body };
      });

      if (outcome.replayed) {
        await this.storage.remove(file.storageKey);
      }

      return { statusCode: outcome.statusCode, body: outcome.body };
    } catch (error) {
      await this.storage.remove(file.storageKey);
      throw error;
    }
  }

  async createDeletionRequest(
    user: CurrentUser,
    docId: number,
    rawReason: string | undefined,
    idempotencyKey: string,
    meta: RequestMeta,
  ): Promise<{ statusCode: number; body: SubmitDocumentResponseDto }> {
    const reason = normalizeFreeText(rawReason);
    const requestHash = hashRequestPayload({
      docId,
      reason,
    });

    const outcome = await this.db.transaction().execute(async (tx) => {
      const claim = await claimIdempotencyKey<SubmitDocumentResponseDto>(tx, {
        userId: user.id,
        key: idempotencyKey,
        endpoint: `POST /documents/${docId}/deletion-requests`,
        requestHash,
      });
      if (!claim.claimed) {
        return claim.replay;
      }

      const doc = await this.repo.findDocumentForUpdate(tx, docId);
      if (!doc) {
        throw new AppError(404, 'NOT_FOUND', 'Document not found.');
      }

      const divisionId = toNum(doc.division_id);
      const departmentId = toNum(doc.department_id);
      const sectionId = toNum(doc.section_id);
      const createdBy = toNum(doc.created_by);

      if (
        doc.state !== 'PUBLISHED' &&
        !canSeeUnpublishedOrg(user, createdBy, divisionId, departmentId)
      ) {
        throw new AppError(404, 'NOT_FOUND', 'Document not found.');
      }

      if (doc.state !== 'PUBLISHED' || doc.current_revision_id === null) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          'Only published documents can be requested for deletion.',
        );
      }

      if (!isImsAdmin(user) && !isUserAssignedToSection(user, sectionId)) {
        throw new AppError(
          403,
          'SECTION_NOT_ASSIGNED',
          'You can request deletion only for documents in your own section.',
        );
      }

      if (reason.length === 0) {
        throw new AppError(422, 'REASON_REQUIRED', 'Give a reason for requesting deletion.');
      }

      const openReq = await this.repo.findOpenRequestForDocument(tx, docId);
      if (openReq) {
        this.throwOpenRequestConflict(user, openReq, divisionId, departmentId);
      }

      const unfinished = await this.repo.findUnfinishedRevisionForDocument(tx, docId);
      if (unfinished) {
        throw new AppError(
          409,
          'CONFLICT',
          'This document has an unfinished draft or rejected revision. Resolve it before requesting deletion.',
        );
      }

      const hodIds = await this.ensureAllApproverLevelsMapped(
        tx,
        divisionId,
        departmentId,
        user.id,
      );

      const currentRevId = toNum(doc.current_revision_id);
      const currentRev = await this.repo.findRevisionForUpdate(tx, docId, currentRevId);
      if (!currentRev) {
        throw new AppError(500, 'INTERNAL', 'Current revision could not be loaded.');
      }

      const createdReq = await this.repo.insertApprovalRequest(tx, {
        type: 'DELETION',
        documentId: docId,
        revisionId: currentRevId,
        fileId: currentRev.file_id,
        reason,
        requestedBy: user.id,
      });

      await this.notificationsRepo.createMany(
        tx,
        hodIds.map((hodId) => ({
          userId: hodId,
          requestId: createdReq.id,
          type: 'APPROVAL_PENDING',
          message: `Deletion request for ${currentRev.document_code} (${currentRev.title}) is awaiting HOD approval.`,
        })),
      );

      const body: SubmitDocumentResponseDto = {
        requestId: createdReq.id,
        type: 'DELETION',
        status: createdReq.status,
        version: createdReq.version,
      };

      await writeAuditLog(tx, {
        actorId: user.id,
        action: 'DELETION_REQUEST_CREATED',
        entityType: 'approval_request',
        entityId: createdReq.id,
        after: { documentId: docId, revisionId: currentRevId, reason },
        ip: meta.ip,
        requestId: meta.requestId,
      });

      await completeIdempotencyKey(tx, { userId: user.id, key: idempotencyKey }, 201, body);

      return { replayed: false, statusCode: 201, body };
    });

    return { statusCode: outcome.statusCode, body: outcome.body };
  }

  async downloadFile(
    user: CurrentUser,
    docId: number,
    revId: number,
    requestedDisposition: FileDisposition | undefined,
    meta: RequestMeta,
  ): Promise<FileDownloadResult> {
    const row = await this.repo.findRevisionFileForDownload(this.db, docId, revId);
    if (!row) {
      throw new AppError(404, 'NOT_FOUND', 'File not found.');
    }

    const divisionId = toNum(row.division_id);
    const departmentId = toNum(row.department_id);
    const docOwnerId = toNum(row.doc_created_by);
    const revOwnerId = toNum(row.rev_created_by);

    const docVisible =
      row.doc_state === 'PUBLISHED' ||
      canSeeUnpublishedOrg(user, docOwnerId, divisionId, departmentId);
    const revVisible =
      row.rev_status === 'APPROVED' ||
      row.rev_status === 'SUPERSEDED' ||
      canSeeUnpublishedOrg(user, revOwnerId, divisionId, departmentId);

    if (!docVisible || !revVisible) {
      throw new AppError(404, 'NOT_FOUND', 'File not found.');
    }

    const disposition: FileDisposition =
      row.mime_type === 'application/pdf' && requestedDisposition !== 'attachment'
        ? 'inline'
        : 'attachment';

    const stream = await this.storage.read(row.storage_key);

    await writeAuditLog(this.db, {
      actorId: user.id,
      action: 'DOCUMENT_FILE_DOWNLOADED',
      entityType: 'document_revision',
      entityId: revId,
      after: {
        documentId: docId,
        documentCode: row.document_code,
        fileId: row.file_id,
        disposition,
      },
      ip: meta.ip,
      requestId: meta.requestId,
    });

    return {
      stream,
      mimeType: row.mime_type,
      originalName: row.original_name,
      sizeBytes: toNum(row.size_bytes),
      disposition,
    };
  }
}

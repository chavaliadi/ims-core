import { sql } from 'kysely';
import type {
  ApprovalActionDto,
  CurrentUser,
  DocumentDetailDto,
  DocumentListItemDto,
  DocumentListQuery,
  DocumentRequestHistoryDto,
  RevisionSummaryDto,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { escapeLikePattern, parseSort, toNum, toOffset } from '../../lib/pagination.js';
import {
  buildDocumentVisibilitySql,
  buildRequestVisibilitySql,
  buildRevisionVisibilitySql,
  canSeeUnpublishedOrg,
} from '../../lib/visibility.js';

export interface DocumentRowForAuth {
  id: string;
  base_code: string;
  division_id: string;
  department_id: string;
  section_id: string;
  standard_id: string;
  category_id: string;
  doc_no: number;
  state: 'UNPUBLISHED' | 'PUBLISHED' | 'DELETED';
  current_revision_id: string | null;
  created_by: string;
  deleted_at: Date | null;
  created_at: Date;
}

export interface RevisionRowForAuth {
  id: string;
  document_id: string;
  issue_no: number;
  revision_no: number;
  document_code: string;
  title: string;
  file_id: string;
  change_summary: string | null;
  status: 'DRAFT' | 'IN_REVIEW' | 'REJECTED' | 'APPROVED' | 'SUPERSEDED';
  effective_date: string | null;
  created_by: string;
  version: number;
  created_at: Date;
}

const DOC_SORT_COLUMNS = {
  createdAt: 'd.created_at',
  title: 'r.title',
  documentCode: 'r.document_code',
  effectiveDate: 'r.effective_date',
} as const;

export class DocumentsRepository {
  async listDocuments(
    db: DbClient,
    user: CurrentUser,
    query: DocumentListQuery,
  ): Promise<{ items: DocumentListItemDto[]; total: number }> {
    const sort = parseSort(query.sort, DOC_SORT_COLUMNS, {
      column: 'd.created_at',
      direction: 'desc',
    });

    // Alias 'documents' and 'document_revisions' so visibility helpers apply in SQL.
    let base = db
      .selectFrom('documents')
      .innerJoin('divisions as dv', 'dv.id', 'documents.division_id')
      .innerJoin('departments as dp', 'dp.id', 'documents.department_id')
      .innerJoin('sections as s', 's.id', 'documents.section_id')
      .innerJoin('standards as st', 'st.id', 'documents.standard_id')
      .innerJoin('categories as c', 'c.id', 'documents.category_id')
      .innerJoin('users as u', 'u.id', 'documents.created_by')
      .innerJoin('document_revisions', (join) => {
        if (query.status === 'ALL') {
          return join
            .onRef('document_revisions.document_id', '=', 'documents.id')
            .on(
              sql<boolean>`(
                (documents.state IN ('PUBLISHED', 'DELETED') AND document_revisions.id = documents.current_revision_id)
                OR (documents.state != 'DELETED' AND document_revisions.status IN ('DRAFT', 'REJECTED'))
                OR document_revisions.id = (
                  SELECT ar_open.revision_id
                  FROM approval_requests ar_open
                  WHERE ar_open.document_id = documents.id
                    AND ar_open.status IN ('PENDING_HOD', 'PENDING_MR', 'PENDING_IMS')
                  LIMIT 1
                )
              )`,
            );
        }
        if (query.status === 'PUBLISHED' || query.status === 'DELETED') {
          return join
            .onRef('document_revisions.document_id', '=', 'documents.id')
            .onRef('document_revisions.id', '=', 'documents.current_revision_id');
        }
        if (query.status === 'DRAFT' || query.status === 'REJECTED') {
          return join
            .onRef('document_revisions.document_id', '=', 'documents.id')
            .on('document_revisions.status', '=', query.status);
        }
        return join
          .onRef('document_revisions.document_id', '=', 'documents.id')
          .on(
            sql<boolean>`document_revisions.id = (SELECT ar_open.revision_id FROM approval_requests ar_open WHERE ar_open.document_id = documents.id AND ar_open.status IN ('PENDING_HOD', 'PENDING_MR', 'PENDING_IMS') LIMIT 1)`,
          );
      })
      .innerJoin('files as f', 'f.id', 'document_revisions.file_id');

    if (query.status === 'PUBLISHED') {
      base = base.where('documents.state', '=', 'PUBLISHED');
    } else if (query.status === 'DRAFT' || query.status === 'REJECTED') {
      base = base
        .where('documents.state', '!=', 'DELETED')
        .where((eb) => buildRevisionVisibilitySql(eb, user));
    } else if (query.status === 'UNDER_REVIEW') {
      base = base
        .where((eb) => buildRevisionVisibilitySql(eb, user))
        .where((eb) =>
          eb.exists(
            eb
              .selectFrom('approval_requests')
              .select('approval_requests.id')
              .whereRef('approval_requests.document_id', '=', 'documents.id')
              .where('approval_requests.status', 'in', [
                'PENDING_HOD',
                'PENDING_MR',
                'PENDING_IMS',
              ])
              .where((reb) => buildRequestVisibilitySql(reb, user)),
          ),
        );
    } else if (query.status === 'ALL') {
      base = base.where((eb) =>
        eb.or([
          eb.and([
            eb('documents.state', '=', 'PUBLISHED'),
            eb('document_revisions.id', '=', eb.ref('documents.current_revision_id')),
            eb('document_revisions.status', '=', 'APPROVED'),
          ]),
          eb.and([
            eb('documents.state', '=', 'DELETED'),
            buildDocumentVisibilitySql(eb, user),
          ]),
          eb.and([
            eb('documents.state', '!=', 'DELETED'),
            eb('document_revisions.status', 'in', ['DRAFT', 'REJECTED']),
            buildRevisionVisibilitySql(eb, user),
          ]),
          eb.and([
            buildRevisionVisibilitySql(eb, user),
            eb.exists(
              eb
                .selectFrom('approval_requests')
                .select('approval_requests.id')
                .whereRef('approval_requests.document_id', '=', 'documents.id')
                .where('approval_requests.status', 'in', [
                  'PENDING_HOD',
                  'PENDING_MR',
                  'PENDING_IMS',
                ])
                .where((reb) => buildRequestVisibilitySql(reb, user)),
            ),
          ]),
        ]),
      );
    } else {
      base = base
        .where('documents.state', '=', 'DELETED')
        .where((eb) => buildDocumentVisibilitySql(eb, user));
    }

    if (query.documentId) {
      const pattern = `%${escapeLikePattern(query.documentId)}%`;
      base = base.where('document_revisions.document_code', 'ilike', pattern);
    }
    if (query.q) {
      const pattern = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([
          eb('document_revisions.title', 'ilike', pattern),
          eb('document_revisions.document_code', 'ilike', pattern),
        ]),
      );
    }
    if (query.divisionId !== undefined) {
      base = base.where('documents.division_id', '=', String(query.divisionId));
    }
    if (query.departmentId !== undefined) {
      base = base.where('documents.department_id', '=', String(query.departmentId));
    }
    if (query.sectionId !== undefined) {
      base = base.where('documents.section_id', '=', String(query.sectionId));
    }
    if (query.categoryId !== undefined) {
      base = base.where('documents.category_id', '=', String(query.categoryId));
    }

    const orderColumn =
      sort.column === 'd.created_at'
        ? 'documents.created_at'
        : sort.column === 'r.title'
          ? 'document_revisions.title'
          : sort.column === 'r.document_code'
            ? 'document_revisions.document_code'
            : 'document_revisions.effective_date';

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          'documents.id',
          'documents.base_code',
          'documents.state',
          'documents.division_id',
          'dv.code as division_code',
          'dv.name as division_name',
          'documents.department_id',
          'dp.code as department_code',
          'dp.name as department_name',
          'documents.section_id',
          's.code as section_code',
          's.name as section_name',
          'documents.standard_id',
          'st.code as standard_code',
          'documents.category_id',
          'c.code as category_code',
          'c.name as category_name',
          'documents.doc_no',
          'documents.created_by',
          'u.full_name as created_by_name',
          'documents.created_at',
          'documents.deleted_at',
          'document_revisions.id as rev_id',
          'document_revisions.document_code as rev_code',
          'document_revisions.title as rev_title',
          'document_revisions.issue_no as rev_issue_no',
          'document_revisions.revision_no as rev_revision_no',
          'document_revisions.status as rev_status',
          'document_revisions.effective_date as rev_effective_date',
          'document_revisions.version as rev_version',
          'f.mime_type as file_mime_type',
          'f.original_name as file_original_name',
        ])
        .orderBy(orderColumn, sort.direction)
        .orderBy('documents.id', 'desc')
        .orderBy('document_revisions.id', 'desc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    if (rows.length === 0) {
      return { items: [], total: toNum(totalRow.total) };
    }

    const docIds = rows.map((r) => r.id);
    const revIds = rows.map((r) => r.rev_id);

    const [openRequests, actionRows] = await Promise.all([
      db
        .selectFrom('approval_requests')
        .select(['id', 'document_id', 'type', 'status', 'requested_by'])
        .where('document_id', 'in', docIds)
        .where('status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
        .execute(),
      db
        .selectFrom('approval_requests as ar')
        .innerJoin('approval_actions as aa', 'aa.request_id', 'ar.id')
        .innerJoin('users as au', 'au.id', 'aa.actor_id')
        .select([
          'ar.revision_id',
          'ar.created_at as req_created_at',
          'aa.level',
          'aa.decision',
          'au.full_name as actor_name',
          'aa.created_at',
        ])
        .where('ar.revision_id', 'in', revIds)
        .orderBy('ar.created_at', 'desc')
        .orderBy('aa.created_at', 'asc')
        .execute(),
    ]);

    const orgByDoc = new Map(
      rows.map((r) => [
        r.id,
        { divisionId: toNum(r.division_id), departmentId: toNum(r.department_id) },
      ]),
    );

    const openByDoc = new Map<string, DocumentListItemDto['openRequest']>();
    for (const req of openRequests) {
      const org = orgByDoc.get(req.document_id);
      if (
        org &&
        canSeeUnpublishedOrg(user, toNum(req.requested_by), org.divisionId, org.departmentId)
      ) {
        openByDoc.set(req.document_id, {
          id: toNum(req.id),
          type: req.type,
          status: req.status,
        });
      }
    }

    const approvalsByRev = new Map<string, DocumentListItemDto['lastApprovals']>();
    for (const action of actionRows) {
      const list = approvalsByRev.get(action.revision_id) ?? [];
      if (!list.some((existing) => existing.level === action.level)) {
        list.push({
          level: action.level,
          decision: action.decision,
          actorName: action.actor_name,
          createdAt: action.created_at.toISOString(),
        });
      }
      approvalsByRev.set(action.revision_id, list);
    }

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        baseCode: r.base_code,
        state: r.state,
        divisionId: toNum(r.division_id),
        divisionCode: r.division_code,
        divisionName: r.division_name,
        departmentId: toNum(r.department_id),
        departmentCode: r.department_code,
        departmentName: r.department_name,
        sectionId: toNum(r.section_id),
        sectionCode: r.section_code,
        sectionName: r.section_name,
        standardId: toNum(r.standard_id),
        standardCode: r.standard_code,
        categoryId: toNum(r.category_id),
        categoryCode: r.category_code,
        categoryName: r.category_name,
        docNo: r.doc_no,
        createdBy: toNum(r.created_by),
        createdByName: r.created_by_name,
        createdAt: r.created_at.toISOString(),
        deletedAt: r.deleted_at ? r.deleted_at.toISOString() : null,
        revision: {
          id: toNum(r.rev_id),
          documentCode: r.rev_code,
          title: r.rev_title,
          issueNo: r.rev_issue_no,
          revisionNo: r.rev_revision_no,
          status: r.rev_status,
          effectiveDate: r.rev_effective_date,
          version: r.rev_version,
          mimeType: r.file_mime_type,
          originalName: r.file_original_name,
        },
        openRequest: openByDoc.get(r.id) ?? null,
        lastApprovals: approvalsByRev.get(r.rev_id) ?? [],
      })),
      total: toNum(totalRow.total),
    };
  }

  async findDocumentForUpdate(
    db: DbClient,
    docId: number,
  ): Promise<DocumentRowForAuth | undefined> {
    return db
      .selectFrom('documents')
      .selectAll()
      .where('id', '=', String(docId))
      .forUpdate()
      .executeTakeFirst();
  }

  async findDocumentById(db: DbClient, docId: number): Promise<DocumentRowForAuth | undefined> {
    return db.selectFrom('documents').selectAll().where('id', '=', String(docId)).executeTakeFirst();
  }

  async findRevisionForUpdate(
    db: DbClient,
    docId: number,
    revId: number,
  ): Promise<RevisionRowForAuth | undefined> {
    return db
      .selectFrom('document_revisions')
      .selectAll()
      .where('id', '=', String(revId))
      .where('document_id', '=', String(docId))
      .forUpdate()
      .executeTakeFirst();
  }

  async findOpenRequestForDocument(
    db: DbClient,
    docId: number,
  ): Promise<
    | { id: string; type: 'NEW' | 'AMENDMENT' | 'DELETION'; status: string; requested_by: string }
    | undefined
  > {
    return db
      .selectFrom('approval_requests')
      .select(['id', 'type', 'status', 'requested_by'])
      .where('document_id', '=', String(docId))
      .where('status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
      .executeTakeFirst();
  }

  async findUnfinishedRevisionForDocument(
    db: DbClient,
    docId: number,
  ): Promise<{ id: string; status: string } | undefined> {
    return db
      .selectFrom('document_revisions')
      .select(['id', 'status'])
      .where('document_id', '=', String(docId))
      .where('status', 'in', ['DRAFT', 'IN_REVIEW', 'REJECTED'])
      .executeTakeFirst();
  }

  async loadActiveOrgForUpload(
    db: DbClient,
    sectionId: number,
    standardId: number,
    categoryId: number,
  ): Promise<{
    divisionId: number;
    divisionCode: string;
    departmentId: number;
    departmentCode: string;
    sectionCode: string;
    standardCode: string;
    categoryCode: string;
  } | null> {
    const [sectionRow, standardRow, categoryRow] = await Promise.all([
      db
        .selectFrom('sections as s')
        .innerJoin('divisions as dv', 'dv.id', 's.division_id')
        .innerJoin('departments as dp', 'dp.id', 's.department_id')
        .select([
          's.code as section_code',
          'dv.id as division_id',
          'dv.code as division_code',
          'dp.id as department_id',
          'dp.code as department_code',
        ])
        .where('s.id', '=', String(sectionId))
        .where('s.is_active', '=', true)
        .where('dv.is_active', '=', true)
        .where('dp.is_active', '=', true)
        .executeTakeFirst(),
      db
        .selectFrom('standards')
        .select('code')
        .where('id', '=', String(standardId))
        .where('is_active', '=', true)
        .executeTakeFirst(),
      db
        .selectFrom('categories')
        .select('code')
        .where('id', '=', String(categoryId))
        .where('is_active', '=', true)
        .executeTakeFirst(),
    ]);

    if (!sectionRow || !standardRow || !categoryRow) {
      return null;
    }

    return {
      divisionId: toNum(sectionRow.division_id),
      divisionCode: sectionRow.division_code,
      departmentId: toNum(sectionRow.department_id),
      departmentCode: sectionRow.department_code,
      sectionCode: sectionRow.section_code,
      standardCode: standardRow.code,
      categoryCode: categoryRow.code,
    };
  }

  async nextDocumentNumber(
    db: DbClient,
    sectionId: number,
    standardId: number,
    categoryId: number,
  ): Promise<number> {
    const row = await db
      .insertInto('document_counters')
      .values({
        section_id: sectionId,
        standard_id: standardId,
        category_id: categoryId,
        last_no: 1,
      })
      .onConflict((oc) =>
        oc.columns(['section_id', 'standard_id', 'category_id']).doUpdateSet({
          last_no: sql<number>`document_counters.last_no + 1`,
        }),
      )
      .returning('last_no')
      .executeTakeFirstOrThrow();

    return row.last_no;
  }

  async insertFile(
    db: DbClient,
    input: {
      storageKey: string;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      sha256: string;
      uploadedBy: number;
    },
  ): Promise<string> {
    const row = await db
      .insertInto('files')
      .values({
        storage_key: input.storageKey,
        original_name: input.originalName,
        mime_type: input.mimeType,
        size_bytes: input.sizeBytes,
        sha256: input.sha256,
        uploaded_by: input.uploadedBy,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return row.id;
  }

  async insertDocument(
    db: DbClient,
    input: {
      baseCode: string;
      divisionId: number;
      departmentId: number;
      sectionId: number;
      standardId: number;
      categoryId: number;
      docNo: number;
      createdBy: number;
    },
  ): Promise<number> {
    const row = await db
      .insertInto('documents')
      .values({
        base_code: input.baseCode,
        division_id: input.divisionId,
        department_id: input.departmentId,
        section_id: input.sectionId,
        standard_id: input.standardId,
        category_id: input.categoryId,
        doc_no: input.docNo,
        state: 'UNPUBLISHED',
        current_revision_id: null,
        created_by: input.createdBy,
        deleted_at: null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async insertRevision(
    db: DbClient,
    input: {
      documentId: number;
      issueNo: number;
      revisionNo: number;
      documentCode: string;
      title: string;
      fileId: string;
      changeSummary: string | null;
      status: 'DRAFT' | 'IN_REVIEW' | 'REJECTED' | 'APPROVED' | 'SUPERSEDED';
      createdBy: number;
    },
  ): Promise<{ id: number; version: number }> {
    const row = await db
      .insertInto('document_revisions')
      .values({
        document_id: input.documentId,
        issue_no: input.issueNo,
        revision_no: input.revisionNo,
        document_code: input.documentCode,
        title: input.title,
        file_id: input.fileId,
        change_summary: input.changeSummary,
        status: input.status,
        effective_date: null,
        created_by: input.createdBy,
        version: 1,
      })
      .returning(['id', 'version'])
      .executeTakeFirstOrThrow();
    return { id: toNum(row.id), version: row.version };
  }

  async updateRevisionDraft(
    db: DbClient,
    revId: number,
    expectedVersion: number,
    input: { title?: string; fileId?: string },
  ): Promise<{ id: number; title: string; file_id: string; version: number } | undefined> {
    const setValues: { title?: string; file_id?: string; version: ReturnType<typeof sql<number>> } =
      { version: sql<number>`version + 1` };
    if (input.title !== undefined) setValues.title = input.title;
    if (input.fileId !== undefined) setValues.file_id = input.fileId;

    const row = await db
      .updateTable('document_revisions')
      .set(setValues)
      .where('id', '=', String(revId))
      .where('version', '=', expectedVersion)
      .where('status', 'in', ['DRAFT', 'REJECTED'])
      .returning(['id', 'title', 'file_id', 'version'])
      .executeTakeFirst();
    if (!row) return undefined;
    return {
      id: toNum(row.id),
      title: row.title,
      file_id: row.file_id,
      version: row.version,
    };
  }

  async setRevisionInReview(
    db: DbClient,
    revId: number,
    expectedVersion: number,
  ): Promise<boolean> {
    const updated = await db
      .updateTable('document_revisions')
      .set({
        status: 'IN_REVIEW',
        version: sql<number>`version + 1`,
      })
      .where('id', '=', String(revId))
      .where('version', '=', expectedVersion)
      .where('status', 'in', ['DRAFT', 'REJECTED'])
      .returning('id')
      .executeTakeFirst();
    return Boolean(updated);
  }

  async maxRevisionNoForIssue(db: DbClient, docId: number, issueNo: number): Promise<number> {
    const row = await db
      .selectFrom('document_revisions')
      .select((eb) => eb.fn.max<number>('revision_no').as('max_rev'))
      .where('document_id', '=', String(docId))
      .where('issue_no', '=', issueNo)
      .executeTakeFirst();
    return row?.max_rev ?? 0;
  }

  async insertApprovalRequest(
    db: DbClient,
    input: {
      type: 'NEW' | 'AMENDMENT' | 'DELETION';
      documentId: number;
      revisionId: number;
      fileId: string;
      reason: string | null;
      requestedBy: number;
    },
  ): Promise<{ id: number; version: number; status: 'PENDING_HOD' }> {
    const row = await db
      .insertInto('approval_requests')
      .values({
        type: input.type,
        document_id: input.documentId,
        revision_id: input.revisionId,
        file_id: input.fileId,
        status: 'PENDING_HOD',
        reason: input.reason,
        requested_by: input.requestedBy,
        closed_at: null,
        version: 1,
      })
      .returning(['id', 'version'])
      .executeTakeFirstOrThrow();
    return { id: toNum(row.id), version: row.version, status: 'PENDING_HOD' };
  }

  async loadDocumentDetailHeader(db: DbClient, docId: number) {
    return db
      .selectFrom('documents as d')
      .innerJoin('divisions as dv', 'dv.id', 'd.division_id')
      .innerJoin('departments as dp', 'dp.id', 'd.department_id')
      .innerJoin('sections as s', 's.id', 'd.section_id')
      .innerJoin('standards as st', 'st.id', 'd.standard_id')
      .innerJoin('categories as c', 'c.id', 'd.category_id')
      .innerJoin('users as u', 'u.id', 'd.created_by')
      .select([
        'd.id',
        'd.base_code',
        'd.state',
        'd.current_revision_id',
        'd.division_id',
        'dv.code as division_code',
        'dv.name as division_name',
        'd.department_id',
        'dp.code as department_code',
        'dp.name as department_name',
        'd.section_id',
        's.code as section_code',
        's.name as section_name',
        'd.standard_id',
        'st.code as standard_code',
        'st.name as standard_name',
        'd.category_id',
        'c.code as category_code',
        'c.name as category_name',
        'd.doc_no',
        'd.created_by',
        'u.full_name as created_by_name',
        'd.created_at',
        'd.deleted_at',
      ])
      .where('d.id', '=', String(docId))
      .executeTakeFirst();
  }

  async loadVisibleRevisionsAndRequests(
    db: DbClient,
    docId: number,
    divisionId: number,
    departmentId: number,
    user: CurrentUser,
  ): Promise<{
    revisions: RevisionSummaryDto[];
    requests: DocumentRequestHistoryDto[];
    openRequestId: number | null;
  }> {
    const revRows = await db
      .selectFrom('document_revisions')
      .innerJoin('documents', 'documents.id', 'document_revisions.document_id')
      .innerJoin('files as f', 'f.id', 'document_revisions.file_id')
      .innerJoin('users as u', 'u.id', 'document_revisions.created_by')
      .select([
        'document_revisions.id',
        'document_revisions.document_id',
        'document_revisions.issue_no',
        'document_revisions.revision_no',
        'document_revisions.document_code',
        'document_revisions.title',
        'document_revisions.change_summary',
        'document_revisions.status',
        'document_revisions.effective_date',
        'document_revisions.version',
        'document_revisions.created_by',
        'u.full_name as created_by_name',
        'document_revisions.created_at',
        'f.id as file_id',
        'f.original_name as file_original_name',
        'f.mime_type as file_mime_type',
        'f.size_bytes as file_size_bytes',
      ])
      .where('document_revisions.document_id', '=', String(docId))
      .where((eb) => buildRevisionVisibilitySql(eb, user))
      .orderBy('document_revisions.issue_no', 'desc')
      .orderBy('document_revisions.revision_no', 'desc')
      .execute();

    const revisions: RevisionSummaryDto[] = revRows.map((row) => ({
      id: toNum(row.id),
      documentId: toNum(row.document_id),
      issueNo: row.issue_no,
      revisionNo: row.revision_no,
      documentCode: row.document_code,
      title: row.title,
      changeSummary: row.change_summary,
      status: row.status,
      effectiveDate: row.effective_date,
      version: row.version,
      createdBy: toNum(row.created_by),
      createdByName: row.created_by_name,
      createdAt: row.created_at.toISOString(),
      file: {
        id: row.file_id,
        originalName: row.file_original_name,
        mimeType: row.file_mime_type,
        sizeBytes: toNum(row.file_size_bytes),
      },
    }));

    const visibleRevIds = new Set(revisions.map((r) => r.id));

    const requestRows = await db
      .selectFrom('approval_requests as ar')
      .innerJoin('users as u', 'u.id', 'ar.requested_by')
      .select([
        'ar.id',
        'ar.type',
        'ar.revision_id',
        'ar.status',
        'ar.reason',
        'ar.requested_by',
        'u.full_name as requested_by_name',
        'ar.created_at',
        'ar.closed_at',
        'ar.version',
      ])
      .where('ar.document_id', '=', String(docId))
      .orderBy('ar.created_at', 'desc')
      .orderBy('ar.id', 'desc')
      .execute();

    const visibleRequests = requestRows.filter(
      (r) =>
        visibleRevIds.has(toNum(r.revision_id)) &&
        canSeeUnpublishedOrg(user, toNum(r.requested_by), divisionId, departmentId),
    );

    const reqIds = visibleRequests.map((r) => r.id);
    const actionRows =
      reqIds.length > 0
        ? await db
            .selectFrom('approval_actions as aa')
            .innerJoin('users as u', 'u.id', 'aa.actor_id')
            .select([
              'aa.id',
              'aa.request_id',
              'aa.level',
              'aa.decision',
              'aa.actor_id',
              'u.full_name as actor_name',
              'aa.remarks',
              'aa.created_at',
            ])
            .where('aa.request_id', 'in', reqIds)
            .orderBy('aa.created_at', 'asc')
            .execute()
        : [];

    const actionsByReq = new Map<string, ApprovalActionDto[]>();
    for (const a of actionRows) {
      const list = actionsByReq.get(a.request_id) ?? [];
      list.push({
        id: toNum(a.id),
        requestId: toNum(a.request_id),
        level: a.level,
        decision: a.decision,
        actorId: toNum(a.actor_id),
        actorName: a.actor_name,
        remarks: a.remarks,
        createdAt: a.created_at.toISOString(),
      });
      actionsByReq.set(a.request_id, list);
    }

    const requests: DocumentRequestHistoryDto[] = visibleRequests.map((r) => ({
      id: toNum(r.id),
      type: r.type,
      revisionId: toNum(r.revision_id),
      status: r.status,
      reason: r.reason,
      requestedBy: toNum(r.requested_by),
      requestedByName: r.requested_by_name,
      createdAt: r.created_at.toISOString(),
      closedAt: r.closed_at ? r.closed_at.toISOString() : null,
      version: r.version,
      actions: actionsByReq.get(r.id) ?? [],
    }));

    const openReq = visibleRequests.find((r) =>
      ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'].includes(r.status),
    );
    const visibleOpenReqId = openReq ? toNum(openReq.id) : null;

    return { revisions, requests, openRequestId: visibleOpenReqId };
  }

  async findRevisionFileForDownload(db: DbClient, docId: number, revId: number) {
    return db
      .selectFrom('document_revisions as r')
      .innerJoin('documents as d', 'd.id', 'r.document_id')
      .innerJoin('files as f', 'f.id', 'r.file_id')
      .select([
        'd.id as doc_id',
        'd.state as doc_state',
        'd.division_id',
        'd.department_id',
        'd.created_by as doc_created_by',
        'r.id as rev_id',
        'r.status as rev_status',
        'r.created_by as rev_created_by',
        'r.document_code',
        'f.id as file_id',
        'f.storage_key',
        'f.original_name',
        'f.mime_type',
        'f.size_bytes',
      ])
      .where('d.id', '=', String(docId))
      .where('r.id', '=', String(revId))
      .executeTakeFirst();
  }
}

export type { DocumentDetailDto };

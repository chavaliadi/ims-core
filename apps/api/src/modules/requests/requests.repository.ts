import { sql } from 'kysely';
import type {
  ApprovalActionDto,
  ApprovalActionLevel,
  ApprovalDecision,
  CurrentUser,
  RequestDetailDto,
  RequestListItemDto,
  RequestListQuery,
  RequestStatus,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { parseSort, toNum, toOffset } from '../../lib/pagination.js';
import { isImsAdmin } from '../../lib/visibility.js';

const REQUEST_SORT_COLUMNS = {
  createdAt: 'ar.created_at',
  status: 'ar.status',
  type: 'ar.type',
} as const;

export class RequestsRepository {
  async listRequests(
    db: DbClient,
    user: CurrentUser,
    query: RequestListQuery,
  ): Promise<{ items: RequestListItemDto[]; total: number }> {
    const sort = parseSort(query.sort, REQUEST_SORT_COLUMNS, {
      column: 'ar.created_at',
      direction: 'desc',
    });

    let base = db
      .selectFrom('approval_requests as ar')
      .innerJoin('documents as d', 'd.id', 'ar.document_id')
      .innerJoin('document_revisions as r', 'r.id', 'ar.revision_id')
      .innerJoin('divisions as dv', 'dv.id', 'd.division_id')
      .innerJoin('departments as dp', 'dp.id', 'd.department_id')
      .innerJoin('sections as s', 's.id', 'd.section_id')
      .innerJoin('categories as c', 'c.id', 'd.category_id')
      .innerJoin('users as u', 'u.id', 'ar.requested_by');

    if (query.box === 'mine') {
      base = base.where('ar.requested_by', '=', String(user.id));
    } else {
      // Actionable inbox: strictly matching role + active approver mappings, never own requests.
      const inboxClauses: Array<ReturnType<typeof sql<boolean>>> = [];

      if (user.roles.includes('HOD')) {
        for (const scope of user.approverScopes) {
          if (scope.level === 'HOD' && scope.departmentId !== null) {
            inboxClauses.push(
              sql<boolean>`(ar.status = 'PENDING_HOD' AND d.division_id = ${String(scope.divisionId)} AND d.department_id = ${String(scope.departmentId)})`,
            );
          }
        }
      }

      if (user.roles.includes('MR')) {
        for (const scope of user.approverScopes) {
          if (scope.level === 'MR') {
            inboxClauses.push(
              sql<boolean>`(ar.status = 'PENDING_MR' AND d.division_id = ${String(scope.divisionId)})`,
            );
          }
        }
      }

      if (isImsAdmin(user)) {
        inboxClauses.push(sql<boolean>`(ar.status = 'PENDING_IMS')`);
      }

      if (inboxClauses.length === 0) {
        return { items: [], total: 0 };
      }

      base = base
        .where('ar.requested_by', '!=', String(user.id))
        .where((eb) => eb.or(inboxClauses));
    }

    if (query.status !== undefined) {
      base = base.where('ar.status', '=', query.status);
    }
    if (query.type !== undefined) {
      base = base.where('ar.type', '=', query.type);
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          'ar.id',
          'ar.type',
          'ar.status',
          'ar.reason',
          'ar.version',
          'ar.created_at',
          'ar.closed_at',
          'ar.requested_by',
          'u.full_name as requested_by_name',
          'd.id as doc_id',
          'd.base_code as doc_base_code',
          'd.state as doc_state',
          'dv.code as division_code',
          'dp.code as department_code',
          's.code as section_code',
          'c.code as category_code',
          'r.id as rev_id',
          'r.document_code as rev_code',
          'r.title as rev_title',
          'r.status as rev_status',
        ])
        .orderBy(sort.column, sort.direction)
        .orderBy('ar.id', 'desc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        type: r.type,
        status: r.status,
        reason: r.reason,
        version: r.version,
        createdAt: r.created_at.toISOString(),
        closedAt: r.closed_at ? r.closed_at.toISOString() : null,
        requestedBy: toNum(r.requested_by),
        requestedByName: r.requested_by_name,
        document: {
          id: toNum(r.doc_id),
          baseCode: r.doc_base_code,
          state: r.doc_state,
          divisionCode: r.division_code,
          departmentCode: r.department_code,
          sectionCode: r.section_code,
          categoryCode: r.category_code,
        },
        revision: {
          id: toNum(r.rev_id),
          documentCode: r.rev_code,
          title: r.rev_title,
          status: r.rev_status,
        },
      })),
      total: toNum(totalRow.total),
    };
  }

  async loadRequestDetail(db: DbClient, requestId: number) {
    const row = await db
      .selectFrom('approval_requests as ar')
      .innerJoin('documents as d', 'd.id', 'ar.document_id')
      .innerJoin('document_revisions as r', 'r.id', 'ar.revision_id')
      .innerJoin('files as f', 'f.id', 'ar.file_id')
      .innerJoin('divisions as dv', 'dv.id', 'd.division_id')
      .innerJoin('departments as dp', 'dp.id', 'd.department_id')
      .innerJoin('sections as s', 's.id', 'd.section_id')
      .innerJoin('categories as c', 'c.id', 'd.category_id')
      .innerJoin('users as u', 'u.id', 'ar.requested_by')
      .select([
        'ar.id',
        'ar.type',
        'ar.status',
        'ar.reason',
        'ar.version',
        'ar.created_at',
        'ar.closed_at',
        'ar.requested_by',
        'u.full_name as requested_by_name',
        'd.id as doc_id',
        'd.base_code as doc_base_code',
        'd.state as doc_state',
        'd.division_id',
        'd.department_id',
        'dv.code as division_code',
        'dv.name as division_name',
        'dp.code as department_code',
        'dp.name as department_name',
        's.code as section_code',
        's.name as section_name',
        'c.code as category_code',
        'r.id as rev_id',
        'r.document_code as rev_code',
        'r.title as rev_title',
        'r.status as rev_status',
        'f.id as file_id',
        'f.original_name as file_original_name',
        'f.mime_type as file_mime_type',
        'f.size_bytes as file_size_bytes',
      ])
      .where('ar.id', '=', String(requestId))
      .executeTakeFirst();

    if (!row) return null;

    const actionRows = await db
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
      .where('aa.request_id', '=', String(requestId))
      .orderBy('aa.created_at', 'asc')
      .execute();

    const actions: ApprovalActionDto[] = actionRows.map((a) => ({
      id: toNum(a.id),
      requestId: toNum(a.request_id),
      level: a.level,
      decision: a.decision,
      actorId: toNum(a.actor_id),
      actorName: a.actor_name,
      remarks: a.remarks,
      createdAt: a.created_at.toISOString(),
    }));

    return { row, actions };
  }

  async lockRequestForDecision(db: DbClient, requestId: number) {
    return db
      .selectFrom('approval_requests')
      .selectAll()
      .where('id', '=', String(requestId))
      .forUpdate()
      .executeTakeFirst();
  }

  async lockDocumentForDecision(db: DbClient, docId: number) {
    return db
      .selectFrom('documents')
      .selectAll()
      .where('id', '=', String(docId))
      .forUpdate()
      .executeTakeFirst();
  }

  async getRevisionBrief(db: DbClient, revId: number) {
    return db
      .selectFrom('document_revisions')
      .select(['id', 'document_code', 'title', 'status', 'version'])
      .where('id', '=', String(revId))
      .executeTakeFirst();
  }

  async insertAction(
    db: DbClient,
    input: {
      requestId: number;
      level: ApprovalActionLevel;
      decision: ApprovalDecision;
      actorId: number;
      remarks: string | null;
    },
  ): Promise<void> {
    await db
      .insertInto('approval_actions')
      .values({
        request_id: input.requestId,
        level: input.level,
        decision: input.decision,
        actor_id: input.actorId,
        remarks: input.remarks,
      })
      .execute();
  }

  async transitionRequestStatus(
    db: DbClient,
    requestId: number,
    expectedStatus: RequestStatus,
    expectedVersion: number,
    nextStatus: RequestStatus,
    closedAt: Date | null,
  ): Promise<{ version: number; status: RequestStatus } | undefined> {
    return db
      .updateTable('approval_requests')
      .set({
        status: nextStatus,
        version: sql<number>`version + 1`,
        closed_at: closedAt,
      })
      .where('id', '=', String(requestId))
      .where('status', '=', expectedStatus)
      .where('version', '=', expectedVersion)
      .returning(['version', 'status'])
      .executeTakeFirst();
  }

  async supersedeRevision(db: DbClient, revId: number): Promise<void> {
    await db
      .updateTable('document_revisions')
      .set({
        status: 'SUPERSEDED',
        version: sql<number>`version + 1`,
      })
      .where('id', '=', String(revId))
      .execute();
  }

  async approveRevision(db: DbClient, revId: number, effectiveDate: string): Promise<void> {
    await db
      .updateTable('document_revisions')
      .set({
        status: 'APPROVED',
        effective_date: effectiveDate,
        version: sql<number>`version + 1`,
      })
      .where('id', '=', String(revId))
      .execute();
  }

  async rejectRevision(db: DbClient, revId: number): Promise<void> {
    await db
      .updateTable('document_revisions')
      .set({
        status: 'REJECTED',
        version: sql<number>`version + 1`,
      })
      .where('id', '=', String(revId))
      .execute();
  }

  async publishDocument(db: DbClient, docId: number, revId: number): Promise<void> {
    await db
      .updateTable('documents')
      .set({
        state: 'PUBLISHED',
        current_revision_id: revId,
        deleted_at: null,
      })
      .where('id', '=', String(docId))
      .execute();
  }

  async softDeleteDocument(db: DbClient, docId: number): Promise<void> {
    await db
      .updateTable('documents')
      .set({
        state: 'DELETED',
        deleted_at: new Date(),
      })
      .where('id', '=', String(docId))
      .execute();
  }
}

export type { RequestDetailDto };

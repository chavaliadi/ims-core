import { sql } from 'kysely';
import type {
  ApprovedReportRowDto,
  CurrentUser,
  DeletedReportRowDto,
  PendingReportRowDto,
  ReportQuery,
  ReportType,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { escapeLikePattern, parseSort, toNum, toOffset } from '../../lib/pagination.js';
import {
  buildDocumentVisibilitySql,
  buildRequestVisibilitySql,
  isImsAdmin,
  userScopedDivisionIds,
} from '../../lib/visibility.js';

export class ReportsRepository {
  async queryApproved(
    db: DbClient,
    user: CurrentUser,
    query: ReportQuery,
    paginated: boolean,
  ): Promise<{ items: ApprovedReportRowDto[]; total: number }> {
    const admin = isImsAdmin(user);
    const divisionIds = userScopedDivisionIds(user).map(String);
    if (!admin && divisionIds.length === 0) {
      return { items: [], total: 0 };
    }

    const sort = parseSort(
      query.sort,
      {
        createdAt: 'documents.created_at',
        documentCode: 'document_revisions.document_code',
        title: 'document_revisions.title',
        effectiveDate: 'document_revisions.effective_date',
      },
      { column: 'document_revisions.effective_date', direction: 'desc' },
    );

    let base = db
      .selectFrom('documents')
      .innerJoin('document_revisions', 'document_revisions.id', 'documents.current_revision_id')
      .innerJoin('files as f', 'f.id', 'document_revisions.file_id')
      .innerJoin('divisions as dv', 'dv.id', 'documents.division_id')
      .innerJoin('departments as dp', 'dp.id', 'documents.department_id')
      .innerJoin('sections as s', 's.id', 'documents.section_id')
      .innerJoin('standards as st', 'st.id', 'documents.standard_id')
      .innerJoin('categories as c', 'c.id', 'documents.category_id')
      .where('documents.state', '=', 'PUBLISHED');

    if (!admin) base = base.where('documents.division_id', 'in', divisionIds);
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
    if (query.standardId !== undefined) {
      base = base.where('documents.standard_id', '=', String(query.standardId));
    }
    if (query.documentId) {
      base = base.where(
        'document_revisions.document_code',
        'ilike',
        `%${escapeLikePattern(query.documentId)}%`,
      );
    }
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([eb('document_revisions.title', 'ilike', p), eb('document_revisions.document_code', 'ilike', p)]),
      );
    }

    let dataQuery = base
      .select([
        'documents.id as document_id',
        'documents.doc_no',
        'document_revisions.id as revision_id',
        'f.mime_type',
        'document_revisions.document_code',
        'document_revisions.title',
        'dv.code as division_code',
        'dv.name as division_name',
        'dp.name as department_name',
        's.name as section_name',
        'st.code as standard_code',
        'c.name as category_name',
        'document_revisions.effective_date',
        sql<Date | null>`(SELECT ar.closed_at FROM approval_requests ar WHERE ar.revision_id = document_revisions.id AND ar.status = 'APPROVED' AND ar.type IN ('NEW','AMENDMENT') ORDER BY ar.closed_at DESC LIMIT 1)`.as(
          'approved_at',
        ),
      ])
      .orderBy(sort.column, sort.direction)
      .orderBy('documents.id', 'desc');

    if (paginated) {
      dataQuery = dataQuery.limit(query.pageSize).offset(toOffset(query.page, query.pageSize));
    }

    const [rows, totalRow] = await Promise.all([
      dataQuery.execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        documentId: toNum(r.document_id),
        revisionId: toNum(r.revision_id),
        mimeType: r.mime_type,
        docNo: r.doc_no,
        documentCode: r.document_code,
        title: r.title,
        divisionCode: r.division_code,
        divisionName: r.division_name,
        departmentName: r.department_name,
        sectionName: r.section_name,
        standardCode: r.standard_code,
        categoryName: r.category_name,
        effectiveDate: r.effective_date,
        approvedAt: r.approved_at ? new Date(r.approved_at).toISOString() : null,
      })),
      total: toNum(totalRow.total),
    };
  }

  async queryPending(
    db: DbClient,
    user: CurrentUser,
    query: ReportQuery,
    paginated: boolean,
  ): Promise<{ items: PendingReportRowDto[]; total: number }> {
    const admin = isImsAdmin(user);
    const divisionIds = userScopedDivisionIds(user).map(String);
    if (!admin && divisionIds.length === 0) {
      return { items: [], total: 0 };
    }

    const sort = parseSort(
      query.sort,
      {
        createdAt: 'ar.created_at',
        documentCode: 'document_revisions.document_code',
        title: 'document_revisions.title',
      },
      { column: 'ar.created_at', direction: 'desc' },
    );

    let base = db
      .selectFrom('approval_requests')
      .innerJoin('documents', 'documents.id', 'approval_requests.document_id')
      .innerJoin('document_revisions', 'document_revisions.id', 'approval_requests.revision_id')
      .innerJoin('files as f', 'f.id', 'document_revisions.file_id')
      .innerJoin('divisions as dv', 'dv.id', 'documents.division_id')
      .innerJoin('departments as dp', 'dp.id', 'documents.department_id')
      .innerJoin('sections as s', 's.id', 'documents.section_id')
      .innerJoin('categories as c', 'c.id', 'documents.category_id')
      .innerJoin('users as u', 'u.id', 'approval_requests.requested_by')
      .where('approval_requests.status', 'in', ['PENDING_HOD', 'PENDING_MR', 'PENDING_IMS'])
      .where((eb) => buildRequestVisibilitySql(eb, user));

    if (!admin) base = base.where('documents.division_id', 'in', divisionIds);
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
    if (query.standardId !== undefined) {
      base = base.where('documents.standard_id', '=', String(query.standardId));
    }
    if (query.documentId) {
      base = base.where(
        'document_revisions.document_code',
        'ilike',
        `%${escapeLikePattern(query.documentId)}%`,
      );
    }
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([eb('document_revisions.title', 'ilike', p), eb('document_revisions.document_code', 'ilike', p)]),
      );
    }

    let dataQuery = base
      .select([
        'approval_requests.id as request_id',
        'documents.id as document_id',
        'documents.doc_no',
        'document_revisions.id as revision_id',
        'f.mime_type',
        'document_revisions.document_code',
        'document_revisions.title',
        'approval_requests.type as request_type',
        'approval_requests.status',
        'dv.code as division_code',
        'dv.name as division_name',
        'dp.name as department_name',
        's.name as section_name',
        'c.name as category_name',
        'u.full_name as requested_by_name',
        'approval_requests.created_at',
      ])
      .orderBy(sort.column === 'ar.created_at' ? 'approval_requests.created_at' : sort.column, sort.direction)
      .orderBy('approval_requests.id', 'desc');

    if (paginated) {
      dataQuery = dataQuery.limit(query.pageSize).offset(toOffset(query.page, query.pageSize));
    }

    const [rows, totalRow] = await Promise.all([
      dataQuery.execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        requestId: toNum(r.request_id),
        documentId: toNum(r.document_id),
        revisionId: toNum(r.revision_id),
        mimeType: r.mime_type,
        docNo: r.doc_no,
        documentCode: r.document_code,
        title: r.title,
        requestType: r.request_type,
        status: r.status,
        divisionCode: r.division_code,
        divisionName: r.division_name,
        departmentName: r.department_name,
        sectionName: r.section_name,
        categoryName: r.category_name,
        requestedByName: r.requested_by_name,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async queryDeleted(
    db: DbClient,
    user: CurrentUser,
    query: ReportQuery,
    paginated: boolean,
  ): Promise<{ items: DeletedReportRowDto[]; total: number }> {
    const admin = isImsAdmin(user);
    const divisionIds = userScopedDivisionIds(user).map(String);
    if (!admin && divisionIds.length === 0) {
      return { items: [], total: 0 };
    }

    const sort = parseSort(
      query.sort,
      {
        deletedAt: 'documents.deleted_at',
        documentCode: 'document_revisions.document_code',
        title: 'document_revisions.title',
      },
      { column: 'documents.deleted_at', direction: 'desc' },
    );

    let base = db
      .selectFrom('documents')
      .innerJoin('document_revisions', 'document_revisions.id', 'documents.current_revision_id')
      .innerJoin('files as f', 'f.id', 'document_revisions.file_id')
      .innerJoin('divisions as dv', 'dv.id', 'documents.division_id')
      .innerJoin('departments as dp', 'dp.id', 'documents.department_id')
      .innerJoin('sections as s', 's.id', 'documents.section_id')
      .innerJoin('standards as st', 'st.id', 'documents.standard_id')
      .innerJoin('categories as c', 'c.id', 'documents.category_id')
      .where('documents.state', '=', 'DELETED')
      .where((eb) => buildDocumentVisibilitySql(eb, user));

    if (!admin) base = base.where('documents.division_id', 'in', divisionIds);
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
    if (query.standardId !== undefined) {
      base = base.where('documents.standard_id', '=', String(query.standardId));
    }
    if (query.documentId) {
      base = base.where(
        'document_revisions.document_code',
        'ilike',
        `%${escapeLikePattern(query.documentId)}%`,
      );
    }
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([eb('document_revisions.title', 'ilike', p), eb('document_revisions.document_code', 'ilike', p)]),
      );
    }

    let dataQuery = base
      .select([
        'documents.id as document_id',
        'documents.doc_no',
        'document_revisions.id as revision_id',
        'f.mime_type',
        'document_revisions.document_code',
        'document_revisions.title',
        'dv.code as division_code',
        'dv.name as division_name',
        'dp.name as department_name',
        's.name as section_name',
        'st.code as standard_code',
        'c.name as category_name',
        'documents.deleted_at',
        sql<string | null>`(SELECT ar.reason FROM approval_requests ar WHERE ar.document_id = documents.id AND ar.type = 'DELETION' AND ar.status = 'APPROVED' ORDER BY ar.closed_at DESC LIMIT 1)`.as(
          'reason',
        ),
      ])
      .orderBy(sort.column, sort.direction)
      .orderBy('documents.id', 'desc');

    if (paginated) {
      dataQuery = dataQuery.limit(query.pageSize).offset(toOffset(query.page, query.pageSize));
    }

    const [rows, totalRow] = await Promise.all([
      dataQuery.execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        documentId: toNum(r.document_id),
        revisionId: toNum(r.revision_id),
        mimeType: r.mime_type,
        docNo: r.doc_no,
        documentCode: r.document_code,
        title: r.title,
        divisionCode: r.division_code,
        divisionName: r.division_name,
        departmentName: r.department_name,
        sectionName: r.section_name,
        standardCode: r.standard_code,
        categoryName: r.category_name,
        deletedAt: r.deleted_at ? r.deleted_at.toISOString() : null,
        reason: r.reason,
      })),
      total: toNum(totalRow.total),
    };
  }

  async run(
    db: DbClient,
    type: ReportType,
    user: CurrentUser,
    query: ReportQuery,
    paginated: boolean,
  ) {
    if (type === 'approved') return this.queryApproved(db, user, query, paginated);
    if (type === 'pending') return this.queryPending(db, user, query, paginated);
    return this.queryDeleted(db, user, query, paginated);
  }
}

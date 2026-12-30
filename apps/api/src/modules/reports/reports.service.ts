import type { Writable } from 'node:stream';
import type { Kysely } from 'kysely';
import type {
  CurrentUser,
  PaginatedResponse,
  ReportQuery,
  ReportRowDto,
  ReportType,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import { writeAuditLog } from '../../lib/audit.js';
import type { RequestMeta } from '../documents/documents.service.js';
import { writeReportExcel } from './reports.excel.js';
import type { ReportsRepository } from './reports.repository.js';

export class ReportsService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: ReportsRepository,
  ) {}

  async getJson(
    type: ReportType,
    user: CurrentUser,
    query: ReportQuery,
  ): Promise<PaginatedResponse<ReportRowDto>> {
    const res = await this.repo.run(this.db, type, user, query, true);
    return {
      data: res.items,
      page: query.page,
      pageSize: query.pageSize,
      total: res.total,
    };
  }

  async streamExcel(
    type: ReportType,
    user: CurrentUser,
    query: ReportQuery,
    output: Writable,
    meta: RequestMeta,
  ): Promise<void> {
    const res = await this.repo.run(this.db, type, user, query, false);
    await writeAuditLog(this.db, {
      actorId: user.id,
      action: 'REPORT_EXPORTED',
      entityType: 'report',
      entityId: type,
      after: { rowCount: res.total, filters: { ...query, format: 'xlsx' } },
      ip: meta.ip,
      requestId: meta.requestId,
    });
    await writeReportExcel(type, res.items, output);
  }
}

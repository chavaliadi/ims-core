import type { Kysely } from 'kysely';
import type {
  ApproverMappingDto,
  ApproverMappingQuery,
  CreateApproverMappingBody,
  PaginatedResponse,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import { toNum } from '../../lib/pagination.js';
import type { ActorMeta } from '../users/users.service.js';
import type { ApproverMappingsRepository } from './approver-mappings.repository.js';

export class ApproverMappingsService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: ApproverMappingsRepository,
  ) {}

  async list(query: ApproverMappingQuery): Promise<PaginatedResponse<ApproverMappingDto>> {
    const res = await this.repo.list(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async create(input: CreateApproverMappingBody, meta: ActorMeta): Promise<ApproverMappingDto> {
    return this.db.transaction().execute(async (tx) => {
      const userCheck = await this.repo.findUserWithRole(tx, input.userId, input.level);
      if (!userCheck.exists || !userCheck.isActive) {
        throw new AppError(422, 'VALIDATION_FAILED', 'Selected user does not exist or is inactive.');
      }
      if (!userCheck.hasRole) {
        throw new AppError(
          422,
          'VALIDATION_FAILED',
          `Selected user must hold the ${input.level} role before mapping.`,
        );
      }

      const existing = await this.repo.findExistingTuple(tx, input);
      let mappingId: number;
      let action = 'SETUP_APPROVER_MAPPING_CREATED';
      let before: ApproverMappingDto | null = null;

      if (existing) {
        if (existing.is_active) {
          throw new AppError(409, 'CONFLICT', 'This approver mapping already exists.');
        }
        mappingId = toNum(existing.id);
        before = await this.repo.findById(tx, mappingId);
        await this.repo.setActive(tx, mappingId, true);
        action = 'SETUP_APPROVER_MAPPING_REACTIVATED';
      } else {
        mappingId = await this.repo.create(tx, input);
      }

      const saved = await this.repo.findById(tx, mappingId);
      if (!saved) throw new AppError(500, 'INTERNAL', 'Failed to load approver mapping.');

      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action,
        entityType: 'approver_mapping',
        entityId: mappingId,
        before,
        after: saved,
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return saved;
    });
  }

  async deactivate(id: number, meta: ActorMeta): Promise<void> {
    await this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findById(tx, id);
      if (!before) {
        throw new AppError(404, 'NOT_FOUND', 'Approver mapping not found.');
      }
      await this.repo.setActive(tx, id, false);
      const after = await this.repo.findById(tx, id);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_APPROVER_MAPPING_DEACTIVATED',
        entityType: 'approver_mapping',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
    });
  }
}

import type { Kysely } from 'kysely';
import type {
  AdminUserDto,
  CreateUserBody,
  MasterListQuery,
  PaginatedResponse,
  UpdateUserBody,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import type { UsersRepository } from './users.repository.js';

export interface ActorMeta {
  actorId: number;
  ip?: string | null;
  requestId?: string | null;
}

export class UsersService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: UsersRepository,
  ) {}

  async list(query: MasterListQuery): Promise<PaginatedResponse<AdminUserDto>> {
    const result = await this.repo.list(this.db, query);
    return {
      data: result.items,
      page: query.page,
      pageSize: query.pageSize,
      total: result.total,
    };
  }

  async create(input: CreateUserBody, meta: ActorMeta): Promise<AdminUserDto> {
    return this.db.transaction().execute(async (tx) => {
      const uniqueSectionIds = Array.from(new Set(input.sectionIds));
      if (uniqueSectionIds.length > 0) {
        const count = await this.repo.countExistingSections(tx, uniqueSectionIds);
        if (count !== uniqueSectionIds.length) {
          throw new AppError(400, 'VALIDATION_FAILED', 'One or more sectionIds do not exist.');
        }
      }

      const userId = await this.repo.insertUser(tx, input);
      await this.repo.replaceRoles(tx, userId, input.roles);
      await this.repo.replaceAssignments(tx, userId, uniqueSectionIds);

      const created = await this.repo.findById(tx, userId);
      if (!created) {
        throw new AppError(500, 'INTERNAL', 'Failed to load created user.');
      }

      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_USER_CREATED',
        entityType: 'user',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return created;
    });
  }

  async update(userId: number, input: UpdateUserBody, meta: ActorMeta): Promise<AdminUserDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findById(tx, userId);
      if (!before) {
        throw new AppError(404, 'NOT_FOUND', 'User not found.');
      }

      if (input.sectionIds !== undefined) {
        const uniqueSectionIds = Array.from(new Set(input.sectionIds));
        if (uniqueSectionIds.length > 0) {
          const count = await this.repo.countExistingSections(tx, uniqueSectionIds);
          if (count !== uniqueSectionIds.length) {
            throw new AppError(400, 'VALIDATION_FAILED', 'One or more sectionIds do not exist.');
          }
        }
        await this.repo.replaceAssignments(tx, userId, uniqueSectionIds);
      }

      await this.repo.updateUser(tx, userId, input);
      if (input.roles !== undefined) {
        await this.repo.replaceRoles(tx, userId, input.roles);
      }

      const after = await this.repo.findById(tx, userId);
      if (!after) {
        throw new AppError(404, 'NOT_FOUND', 'User not found.');
      }

      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_USER_UPDATED',
        entityType: 'user',
        entityId: userId,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });

      return after;
    });
  }
}

import type { Kysely } from 'kysely';
import type {
  CategoryDto,
  DepartmentDto,
  DivisionDto,
  LookupsQuery,
  LookupsResponseDto,
  MasterListQuery,
  PaginatedResponse,
  SectionDto,
  StandardDto,
} from '@ims/shared';
import type { Database } from '../../db/types.js';
import { AppError } from '../../lib/errors.js';
import { writeAuditLog } from '../../lib/audit.js';
import type { ActorMeta } from '../users/users.service.js';
import type { MasterDataRepository } from './master-data.repository.js';

export class MasterDataService {
  constructor(
    private readonly db: Kysely<Database>,
    private readonly repo: MasterDataRepository,
  ) {}

  async getLookups(query: LookupsQuery): Promise<LookupsResponseDto> {
    return this.repo.getLookups(this.db, query);
  }

  async listDivisions(query: MasterListQuery): Promise<PaginatedResponse<DivisionDto>> {
    const res = await this.repo.listDivisions(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async createDivision(
    input: {
      code: string;
      name: string;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
    },
    meta: ActorMeta,
  ): Promise<DivisionDto> {
    return this.db.transaction().execute(async (tx) => {
      const created = await this.repo.createDivision(tx, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_DIVISION_CREATED',
        entityType: 'division',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return created;
    });
  }

  async updateDivision(
    id: number,
    input: {
      code?: string;
      name?: string;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
    },
    meta: ActorMeta,
  ): Promise<DivisionDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findDivision(tx, id);
      if (!before) throw new AppError(404, 'NOT_FOUND', 'Division not found.');
      const after = await this.repo.updateDivision(tx, id, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_DIVISION_UPDATED',
        entityType: 'division',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return after;
    });
  }

  async listDepartments(query: MasterListQuery): Promise<PaginatedResponse<DepartmentDto>> {
    const res = await this.repo.listDepartments(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async createDepartment(
    input: { code: string; name: string; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<DepartmentDto> {
    return this.db.transaction().execute(async (tx) => {
      const created = await this.repo.createDepartment(tx, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_DEPARTMENT_CREATED',
        entityType: 'department',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return created;
    });
  }

  async updateDepartment(
    id: number,
    input: { code?: string; name?: string; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<DepartmentDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findDepartment(tx, id);
      if (!before) throw new AppError(404, 'NOT_FOUND', 'Department not found.');
      const after = await this.repo.updateDepartment(tx, id, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_DEPARTMENT_UPDATED',
        entityType: 'department',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return after;
    });
  }

  async listSections(query: MasterListQuery): Promise<PaginatedResponse<SectionDto>> {
    const res = await this.repo.listSections(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async createSection(
    input: {
      divisionId: number;
      departmentId: number;
      code: string;
      name: string;
      isActive?: boolean;
    },
    meta: ActorMeta,
  ): Promise<SectionDto> {
    return this.db.transaction().execute(async (tx) => {
      const id = await this.repo.createSection(tx, input);
      const created = await this.repo.findSection(tx, id);
      if (!created) throw new AppError(500, 'INTERNAL', 'Failed to load created section.');
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_SECTION_CREATED',
        entityType: 'section',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return created;
    });
  }

  async updateSection(
    id: number,
    input: {
      divisionId?: number;
      departmentId?: number;
      code?: string;
      name?: string;
      isActive?: boolean;
    },
    meta: ActorMeta,
  ): Promise<SectionDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findSection(tx, id);
      if (!before) throw new AppError(404, 'NOT_FOUND', 'Section not found.');
      await this.repo.updateSection(tx, id, input);
      const after = await this.repo.findSection(tx, id);
      if (!after) throw new AppError(404, 'NOT_FOUND', 'Section not found.');
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_SECTION_UPDATED',
        entityType: 'section',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return after;
    });
  }

  async listStandards(query: MasterListQuery): Promise<PaginatedResponse<StandardDto>> {
    const res = await this.repo.listStandards(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async createStandard(
    input: { code: string; name: string; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<StandardDto> {
    return this.db.transaction().execute(async (tx) => {
      const created = await this.repo.createStandard(tx, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_STANDARD_CREATED',
        entityType: 'standard',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return created;
    });
  }

  async updateStandard(
    id: number,
    input: { code?: string; name?: string; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<StandardDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findStandard(tx, id);
      if (!before) throw new AppError(404, 'NOT_FOUND', 'Standard not found.');
      const after = await this.repo.updateStandard(tx, id, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_STANDARD_UPDATED',
        entityType: 'standard',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return after;
    });
  }

  async listCategories(query: MasterListQuery): Promise<PaginatedResponse<CategoryDto>> {
    const res = await this.repo.listCategories(this.db, query);
    return { data: res.items, page: query.page, pageSize: query.pageSize, total: res.total };
  }

  async createCategory(
    input: { code: string; name: string; pyramidLevel?: number | null; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<CategoryDto> {
    return this.db.transaction().execute(async (tx) => {
      const created = await this.repo.createCategory(tx, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_CATEGORY_CREATED',
        entityType: 'category',
        entityId: created.id,
        after: created,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return created;
    });
  }

  async updateCategory(
    id: number,
    input: { code?: string; name?: string; pyramidLevel?: number | null; isActive?: boolean },
    meta: ActorMeta,
  ): Promise<CategoryDto> {
    return this.db.transaction().execute(async (tx) => {
      const before = await this.repo.findCategory(tx, id);
      if (!before) throw new AppError(404, 'NOT_FOUND', 'Category not found.');
      const after = await this.repo.updateCategory(tx, id, input);
      await writeAuditLog(tx, {
        actorId: meta.actorId,
        action: 'SETUP_CATEGORY_UPDATED',
        entityType: 'category',
        entityId: id,
        before,
        after,
        ip: meta.ip,
        requestId: meta.requestId,
      });
      return after;
    });
  }
}

import type {
  ApproverLevel,
  ApproverMappingDto,
  ApproverMappingQuery,
  CreateApproverMappingBody,
  Role,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { toNum, toOffset } from '../../lib/pagination.js';

export class ApproverMappingsRepository {
  async list(
    db: DbClient,
    query: ApproverMappingQuery,
  ): Promise<{ items: ApproverMappingDto[]; total: number }> {
    let base = db
      .selectFrom('approver_mappings as am')
      .innerJoin('users as u', 'u.id', 'am.user_id')
      .innerJoin('divisions as dv', 'dv.id', 'am.division_id')
      .leftJoin('departments as d', 'd.id', 'am.department_id');

    if (!query.includeInactive) {
      base = base.where('am.is_active', '=', true);
    }
    if (query.level !== undefined) {
      base = base.where('am.level', '=', query.level);
    }
    if (query.divisionId !== undefined) {
      base = base.where('am.division_id', '=', String(query.divisionId));
    }
    if (query.departmentId !== undefined) {
      base = base.where('am.department_id', '=', String(query.departmentId));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          'am.id',
          'am.level',
          'am.user_id',
          'u.full_name as user_name',
          'u.email as user_email',
          'am.division_id',
          'dv.code as division_code',
          'dv.name as division_name',
          'am.department_id',
          'd.code as department_code',
          'd.name as department_name',
          'am.is_active',
          'am.created_at',
        ])
        .orderBy('am.level', 'asc')
        .orderBy('dv.code', 'asc')
        .orderBy('d.code', 'asc')
        .orderBy('u.full_name', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((row) => ({
        id: toNum(row.id),
        level: row.level,
        userId: toNum(row.user_id),
        userName: row.user_name,
        userEmail: row.user_email,
        divisionId: toNum(row.division_id),
        divisionCode: row.division_code,
        divisionName: row.division_name,
        departmentId: row.department_id === null ? null : toNum(row.department_id),
        departmentCode: row.department_code,
        departmentName: row.department_name,
        isActive: row.is_active,
        createdAt: row.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findById(db: DbClient, id: number): Promise<ApproverMappingDto | null> {
    const row = await db
      .selectFrom('approver_mappings as am')
      .innerJoin('users as u', 'u.id', 'am.user_id')
      .innerJoin('divisions as dv', 'dv.id', 'am.division_id')
      .leftJoin('departments as d', 'd.id', 'am.department_id')
      .select([
        'am.id',
        'am.level',
        'am.user_id',
        'u.full_name as user_name',
        'u.email as user_email',
        'am.division_id',
        'dv.code as division_code',
        'dv.name as division_name',
        'am.department_id',
        'd.code as department_code',
        'd.name as department_name',
        'am.is_active',
        'am.created_at',
      ])
      .where('am.id', '=', String(id))
      .executeTakeFirst();

    if (!row) return null;
    return {
      id: toNum(row.id),
      level: row.level,
      userId: toNum(row.user_id),
      userName: row.user_name,
      userEmail: row.user_email,
      divisionId: toNum(row.division_id),
      divisionCode: row.division_code,
      divisionName: row.division_name,
      departmentId: row.department_id === null ? null : toNum(row.department_id),
      departmentCode: row.department_code,
      departmentName: row.department_name,
      isActive: row.is_active,
      createdAt: row.created_at.toISOString(),
    };
  }

  async findExistingTuple(
    db: DbClient,
    input: CreateApproverMappingBody,
  ): Promise<{ id: string; is_active: boolean } | undefined> {
    let q = db
      .selectFrom('approver_mappings')
      .select(['id', 'is_active'])
      .where('level', '=', input.level)
      .where('user_id', '=', String(input.userId))
      .where('division_id', '=', String(input.divisionId));

    if (input.level === 'HOD' && input.departmentId != null) {
      q = q.where('department_id', '=', String(input.departmentId));
    } else {
      q = q.where('department_id', 'is', null);
    }
    return q.executeTakeFirst();
  }

  async findUserWithRole(
    db: DbClient,
    userId: number,
    requiredRole: Role,
  ): Promise<{ exists: boolean; isActive: boolean; hasRole: boolean }> {
    const user = await db
      .selectFrom('users')
      .select(['id', 'is_active'])
      .where('id', '=', String(userId))
      .executeTakeFirst();
    if (!user) return { exists: false, isActive: false, hasRole: false };

    const role = await db
      .selectFrom('user_roles')
      .select('role')
      .where('user_id', '=', user.id)
      .where('role', '=', requiredRole)
      .executeTakeFirst();

    return { exists: true, isActive: user.is_active, hasRole: Boolean(role) };
  }

  async create(db: DbClient, input: CreateApproverMappingBody): Promise<number> {
    const row = await db
      .insertInto('approver_mappings')
      .values({
        level: input.level,
        user_id: input.userId,
        division_id: input.divisionId,
        department_id: input.level === 'HOD' ? (input.departmentId ?? null) : null,
        is_active: true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async setActive(db: DbClient, id: number, isActive: boolean): Promise<void> {
    await db
      .updateTable('approver_mappings')
      .set({ is_active: isActive })
      .where('id', '=', String(id))
      .execute();
  }

  async isActiveImsAdmin(db: DbClient, userId: number): Promise<boolean> {
    const row = await db
      .selectFrom('users as u')
      .innerJoin('user_roles as ur', 'ur.user_id', 'u.id')
      .select('u.id')
      .where('u.id', '=', String(userId))
      .where('u.is_active', '=', true)
      .where('ur.role', '=', 'IMS_ADMIN')
      .executeTakeFirst();
    return Boolean(row);
  }

  async isUserMapped(
    db: DbClient,
    userId: number,
    level: ApproverLevel,
    divisionId: number,
    departmentId: number | null,
  ): Promise<boolean> {
    let q = db
      .selectFrom('approver_mappings as am')
      .innerJoin('users as u', 'u.id', 'am.user_id')
      .innerJoin('user_roles as ur', 'ur.user_id', 'u.id')
      .innerJoin('divisions as dv', 'dv.id', 'am.division_id')
      .leftJoin('departments as d', 'd.id', 'am.department_id')
      .select('am.id')
      .where('am.user_id', '=', String(userId))
      .where('am.level', '=', level)
      .where('am.division_id', '=', String(divisionId))
      .where('am.is_active', '=', true)
      .where('u.is_active', '=', true)
      .where('ur.role', '=', level)
      .where('dv.is_active', '=', true);

    if (level === 'HOD') {
      q = q
        .where('am.department_id', '=', String(departmentId as number))
        .where('d.is_active', '=', true);
    } else {
      q = q.where('am.department_id', 'is', null);
    }

    const row = await q.executeTakeFirst();
    return Boolean(row);
  }

  async listActiveApproverIdsForLevel(
    db: DbClient,
    level: ApproverLevel | 'IMS_ADMIN',
    divisionId: number,
    departmentId: number,
    excludeUserId: number,
  ): Promise<number[]> {
    if (level === 'IMS_ADMIN') {
      const rows = await db
        .selectFrom('users as u')
        .innerJoin('user_roles as ur', 'ur.user_id', 'u.id')
        .select('u.id')
        .where('u.is_active', '=', true)
        .where('ur.role', '=', 'IMS_ADMIN')
        .where('u.id', '!=', String(excludeUserId))
        .execute();
      return rows.map((r) => toNum(r.id));
    }

    let q = db
      .selectFrom('approver_mappings as am')
      .innerJoin('users as u', 'u.id', 'am.user_id')
      .innerJoin('user_roles as ur', 'ur.user_id', 'u.id')
      .innerJoin('divisions as dv', 'dv.id', 'am.division_id')
      .leftJoin('departments as d', 'd.id', 'am.department_id')
      .select('am.user_id')
      .where('am.level', '=', level)
      .where('am.division_id', '=', String(divisionId))
      .where('am.is_active', '=', true)
      .where('u.is_active', '=', true)
      .where('ur.role', '=', level)
      .where('dv.is_active', '=', true)
      .where('am.user_id', '!=', String(excludeUserId));

    if (level === 'HOD') {
      q = q.where('am.department_id', '=', String(departmentId)).where('d.is_active', '=', true);
    } else {
      q = q.where('am.department_id', 'is', null);
    }

    const rows = await q.execute();
    return rows.map((r) => toNum(r.user_id));
  }
}

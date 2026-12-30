import type { AdminUserDto, CreateUserBody, MasterListQuery, Role, UpdateUserBody } from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { escapeLikePattern, toNum, toOffset } from '../../lib/pagination.js';

export class UsersRepository {
  async list(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: AdminUserDto[]; total: number }> {
    let base = db.selectFrom('users');
    if (!query.includeInactive) {
      base = base.where('is_active', '=', true);
    }
    if (query.q) {
      const pattern = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([
          eb('full_name', 'ilike', pattern),
          eb('email', 'ilike', pattern),
          eb('employee_code', 'ilike', pattern),
        ]),
      );
    }

    const [userRows, totalRow] = await Promise.all([
      base
        .select(['id', 'email', 'full_name', 'employee_code', 'is_active', 'created_at'])
        .orderBy('full_name', 'asc')
        .orderBy('id', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    if (userRows.length === 0) {
      return { items: [], total: toNum(totalRow.total) };
    }

    const userIds = userRows.map((u) => u.id);
    const [roleRows, assignmentRows] = await Promise.all([
      db
        .selectFrom('user_roles')
        .select(['user_id', 'role'])
        .where('user_id', 'in', userIds)
        .orderBy('role', 'asc')
        .execute(),
      db
        .selectFrom('user_assignments as ua')
        .innerJoin('sections as s', 's.id', 'ua.section_id')
        .innerJoin('departments as d', 'd.id', 's.department_id')
        .innerJoin('divisions as dv', 'dv.id', 's.division_id')
        .select([
          'ua.user_id',
          's.id as section_id',
          'dv.code as division_code',
          'd.code as department_code',
          's.code as section_code',
          's.name as section_name',
        ])
        .where('ua.user_id', 'in', userIds)
        .orderBy('dv.code', 'asc')
        .orderBy('d.code', 'asc')
        .orderBy('s.code', 'asc')
        .execute(),
    ]);

    const rolesByUser = new Map<string, Role[]>();
    for (const row of roleRows) {
      const list = rolesByUser.get(row.user_id) ?? [];
      list.push(row.role);
      rolesByUser.set(row.user_id, list);
    }

    const assignmentsByUser = new Map<string, AdminUserDto['assignments']>();
    for (const row of assignmentRows) {
      const list = assignmentsByUser.get(row.user_id) ?? [];
      list.push({
        sectionId: toNum(row.section_id),
        divisionCode: row.division_code,
        departmentCode: row.department_code,
        sectionCode: row.section_code,
        sectionName: row.section_name,
      });
      assignmentsByUser.set(row.user_id, list);
    }

    return {
      items: userRows.map((row) => {
        const assignments = assignmentsByUser.get(row.id) ?? [];
        return {
          id: toNum(row.id),
          email: row.email,
          fullName: row.full_name,
          employeeCode: row.employee_code,
          isActive: row.is_active,
          roles: rolesByUser.get(row.id) ?? [],
          sectionIds: assignments.map((a) => a.sectionId),
          assignments,
          createdAt: row.created_at.toISOString(),
        };
      }),
      total: toNum(totalRow.total),
    };
  }

  async findById(db: DbClient, userId: number): Promise<AdminUserDto | null> {
    const user = await db
      .selectFrom('users')
      .select(['id', 'email', 'full_name', 'employee_code', 'is_active', 'created_at'])
      .where('id', '=', String(userId))
      .executeTakeFirst();
    if (!user) return null;

    const [roleRows, assignmentRows] = await Promise.all([
      db
        .selectFrom('user_roles')
        .select('role')
        .where('user_id', '=', user.id)
        .orderBy('role', 'asc')
        .execute(),
      db
        .selectFrom('user_assignments as ua')
        .innerJoin('sections as s', 's.id', 'ua.section_id')
        .innerJoin('departments as d', 'd.id', 's.department_id')
        .innerJoin('divisions as dv', 'dv.id', 's.division_id')
        .select([
          's.id as section_id',
          'dv.code as division_code',
          'd.code as department_code',
          's.code as section_code',
          's.name as section_name',
        ])
        .where('ua.user_id', '=', user.id)
        .orderBy('dv.code', 'asc')
        .orderBy('d.code', 'asc')
        .orderBy('s.code', 'asc')
        .execute(),
    ]);

    const assignments = assignmentRows.map((row) => ({
      sectionId: toNum(row.section_id),
      divisionCode: row.division_code,
      departmentCode: row.department_code,
      sectionCode: row.section_code,
      sectionName: row.section_name,
    }));

    return {
      id: toNum(user.id),
      email: user.email,
      fullName: user.full_name,
      employeeCode: user.employee_code,
      isActive: user.is_active,
      roles: roleRows.map((r) => r.role),
      sectionIds: assignments.map((a) => a.sectionId),
      assignments,
      createdAt: user.created_at.toISOString(),
    };
  }

  async insertUser(db: DbClient, input: CreateUserBody): Promise<number> {
    const row = await db
      .insertInto('users')
      .values({
        sso_subject: null,
        email: input.email,
        full_name: input.fullName,
        employee_code: input.employeeCode ?? null,
        is_active: input.isActive ?? true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async updateUser(db: DbClient, userId: number, input: UpdateUserBody): Promise<void> {
    const values: {
      email?: string;
      full_name?: string;
      employee_code?: string | null;
      is_active?: boolean;
    } = {};
    if (input.email !== undefined) values.email = input.email;
    if (input.fullName !== undefined) values.full_name = input.fullName;
    if (input.employeeCode !== undefined) values.employee_code = input.employeeCode;
    if (input.isActive !== undefined) values.is_active = input.isActive;

    if (Object.keys(values).length === 0) return;

    await db.updateTable('users').set(values).where('id', '=', String(userId)).execute();
  }

  async replaceRoles(db: DbClient, userId: number, roles: Role[]): Promise<void> {
    const uniqueRoles = Array.from(new Set(roles));
    await db.deleteFrom('user_roles').where('user_id', '=', String(userId)).execute();
    if (uniqueRoles.length === 0) return;
    await db
      .insertInto('user_roles')
      .values(uniqueRoles.map((role) => ({ user_id: userId, role })))
      .execute();
  }

  async replaceAssignments(db: DbClient, userId: number, sectionIds: number[]): Promise<void> {
    const uniqueIds = Array.from(new Set(sectionIds));
    await db.deleteFrom('user_assignments').where('user_id', '=', String(userId)).execute();
    if (uniqueIds.length === 0) return;
    await db
      .insertInto('user_assignments')
      .values(uniqueIds.map((sectionId) => ({ user_id: userId, section_id: sectionId })))
      .execute();
  }

  async countExistingSections(db: DbClient, sectionIds: number[]): Promise<number> {
    if (sectionIds.length === 0) return 0;
    const uniqueIds = Array.from(new Set(sectionIds)).map(String);
    const row = await db
      .selectFrom('sections')
      .select((eb) => eb.fn.countAll<string>().as('cnt'))
      .where('id', 'in', uniqueIds)
      .executeTakeFirstOrThrow();
    return toNum(row.cnt);
  }
}

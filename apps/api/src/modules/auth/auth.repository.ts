import type { CurrentUser, Role, UserApproverScopeDto, UserAssignmentDto } from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { toNum } from '../../lib/pagination.js';

export interface AuthUserRow {
  id: string;
  sso_subject: string | null;
  email: string;
  full_name: string;
  employee_code: string | null;
  is_active: boolean;
}

export class AuthRepository {
  async findUserById(db: DbClient, userId: number): Promise<AuthUserRow | undefined> {
    return db
      .selectFrom('users')
      .select(['id', 'sso_subject', 'email', 'full_name', 'employee_code', 'is_active'])
      .where('id', '=', String(userId))
      .executeTakeFirst();
  }

  async findUserByEmail(db: DbClient, email: string): Promise<AuthUserRow | undefined> {
    return db
      .selectFrom('users')
      .select(['id', 'sso_subject', 'email', 'full_name', 'employee_code', 'is_active'])
      .where('email', '=', email)
      .executeTakeFirst();
  }

  async findUserBySsoSubject(db: DbClient, subject: string): Promise<AuthUserRow | undefined> {
    return db
      .selectFrom('users')
      .select(['id', 'sso_subject', 'email', 'full_name', 'employee_code', 'is_active'])
      .where('sso_subject', '=', subject)
      .executeTakeFirst();
  }

  async bindSsoSubject(db: DbClient, userId: number, subject: string): Promise<void> {
    await db
      .updateTable('users')
      .set({ sso_subject: subject })
      .where('id', '=', String(userId))
      .where('sso_subject', 'is', null)
      .execute();
  }

  async loadCurrentUser(db: DbClient, userId: number): Promise<CurrentUser | null> {
    const user = await this.findUserById(db, userId);
    if (!user || !user.is_active) {
      return null;
    }

    const [roleRows, assignmentRows, mappingRows] = await Promise.all([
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
          's.code as section_code',
          's.name as section_name',
          'd.id as department_id',
          'd.code as department_code',
          'd.name as department_name',
          'dv.id as division_id',
          'dv.code as division_code',
          'dv.name as division_name',
        ])
        .where('ua.user_id', '=', user.id)
        .where('s.is_active', '=', true)
        .where('d.is_active', '=', true)
        .where('dv.is_active', '=', true)
        .orderBy('dv.code', 'asc')
        .orderBy('d.code', 'asc')
        .orderBy('s.code', 'asc')
        .execute(),
      db
        .selectFrom('approver_mappings as am')
        .innerJoin('divisions as dv', 'dv.id', 'am.division_id')
        .leftJoin('departments as d', 'd.id', 'am.department_id')
        .select([
          'am.level',
          'dv.id as division_id',
          'dv.code as division_code',
          'd.id as department_id',
          'd.code as department_code',
        ])
        .where('am.user_id', '=', user.id)
        .where('am.is_active', '=', true)
        .where('dv.is_active', '=', true)
        .where((eb) => eb.or([eb('am.level', '=', 'MR'), eb('d.is_active', '=', true)]))
        .orderBy('am.level', 'asc')
        .orderBy('dv.code', 'asc')
        .execute(),
    ]);

    const roles: Role[] = roleRows.map((row) => row.role);
    const assignments: UserAssignmentDto[] = assignmentRows.map((row) => ({
      sectionId: toNum(row.section_id),
      sectionCode: row.section_code,
      sectionName: row.section_name,
      departmentId: toNum(row.department_id),
      departmentCode: row.department_code,
      departmentName: row.department_name,
      divisionId: toNum(row.division_id),
      divisionCode: row.division_code,
      divisionName: row.division_name,
    }));
    const approverScopes: UserApproverScopeDto[] = mappingRows.map((row) => ({
      level: row.level,
      divisionId: toNum(row.division_id),
      divisionCode: row.division_code,
      departmentId: row.department_id === null ? null : toNum(row.department_id),
      departmentCode: row.department_code,
    }));

    return {
      id: toNum(user.id),
      email: user.email,
      fullName: user.full_name,
      employeeCode: user.employee_code,
      isActive: user.is_active,
      roles,
      assignments,
      approverScopes,
    };
  }
}

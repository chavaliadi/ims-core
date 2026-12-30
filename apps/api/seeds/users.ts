import type { Transaction } from 'kysely';
import type { Role } from '@ims/shared';
import type { Database } from '../src/db/types.js';
import { toNum } from '../src/lib/pagination.js';
import type { SeededMaster } from './master.js';

export interface SeededUsers {
  userId: number;
  hodId: number;
  mrId: number;
  adminId: number;
}

const DEMO_USERS: Array<{
  key: keyof SeededUsers;
  email: string;
  fullName: string;
  employeeCode: string;
  roles: Role[];
}> = [
  {
    key: 'userId',
    email: 'user@example.com',
    fullName: 'Asha Verma (Demo User)',
    employeeCode: 'DEMO-001',
    roles: ['USER'],
  },
  {
    key: 'hodId',
    email: 'hod@example.com',
    fullName: 'Rajesh Mehta (Demo HOD)',
    employeeCode: 'DEMO-002',
    roles: ['HOD'],
  },
  {
    key: 'mrId',
    email: 'mr@example.com',
    fullName: 'Vikram Singh (Demo MR)',
    employeeCode: 'DEMO-003',
    roles: ['MR'],
  },
  {
    key: 'adminId',
    email: 'admin@example.com',
    fullName: 'Neha Sharma (Demo IMS Admin)',
    employeeCode: 'DEMO-004',
    roles: ['IMS_ADMIN'],
  },
];

export async function seedUsers(
  tx: Transaction<Database>,
  master: SeededMaster,
): Promise<SeededUsers> {
  const result: SeededUsers = { userId: 0, hodId: 0, mrId: 0, adminId: 0 };
  const minesSectionId = master.sectionIds['S1/02/03'] as number;
  const s1DivisionId = master.divisionIds['S1'] as number;
  const minesDeptId = master.departmentIds['02'] as number;

  for (const demo of DEMO_USERS) {
    await tx
      .insertInto('users')
      .values({
        sso_subject: null,
        email: demo.email,
        full_name: demo.fullName,
        employee_code: demo.employeeCode,
        is_active: true,
      })
      .onConflict((oc) => oc.column('email').doNothing())
      .execute();

    const row = await tx
      .selectFrom('users')
      .select('id')
      .where('email', '=', demo.email)
      .executeTakeFirstOrThrow();
    const id = toNum(row.id);
    result[demo.key] = id;

    for (const role of demo.roles) {
      await tx
        .insertInto('user_roles')
        .values({ user_id: id, role })
        .onConflict((oc) => oc.columns(['user_id', 'role']).doNothing())
        .execute();
    }

    await tx
      .insertInto('user_assignments')
      .values({ user_id: id, section_id: minesSectionId })
      .onConflict((oc) => oc.columns(['user_id', 'section_id']).doNothing())
      .execute();
  }

  // Approver mappings for S1/Mines (HOD) and S1 (MR).
  const existingHod = await tx
    .selectFrom('approver_mappings')
    .select('id')
    .where('level', '=', 'HOD')
    .where('user_id', '=', String(result.hodId))
    .where('division_id', '=', String(s1DivisionId))
    .where('department_id', '=', String(minesDeptId))
    .executeTakeFirst();

  if (!existingHod) {
    await tx
      .insertInto('approver_mappings')
      .values({
        level: 'HOD',
        user_id: result.hodId,
        division_id: s1DivisionId,
        department_id: minesDeptId,
        is_active: true,
      })
      .execute();
  }

  const existingMr = await tx
    .selectFrom('approver_mappings')
    .select('id')
    .where('level', '=', 'MR')
    .where('user_id', '=', String(result.mrId))
    .where('division_id', '=', String(s1DivisionId))
    .where('department_id', 'is', null)
    .executeTakeFirst();

  if (!existingMr) {
    await tx
      .insertInto('approver_mappings')
      .values({
        level: 'MR',
        user_id: result.mrId,
        division_id: s1DivisionId,
        department_id: null,
        is_active: true,
      })
      .execute();
  }

  return result;
}

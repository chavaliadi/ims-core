import type { Transaction } from 'kysely';
import type { Database } from '../src/db/types.js';
import { toNum } from '../src/lib/pagination.js';

export interface SeededMaster {
  divisionIds: Record<string, number>;
  departmentIds: Record<string, number>;
  sectionIds: Record<string, number>;
  standardIds: Record<string, number>;
  categoryIds: Record<string, number>;
}

// Demo master data based on the blueprint screenshots.
// Coordinates are approximate, unverified locations for demo map display only.
const DIVISIONS = [
  { code: 'S1', name: 'Unit-I/II (Demo)', latitude: 26.1032, longitude: 74.0938 },
  { code: 'B9', name: 'Unit-IX/X (Demo)', latitude: 26.1154, longitude: 74.1011 },
  { code: 'CC1', name: 'Raipur (Demo)', latitude: 21.4667, longitude: 81.9167 },
] as const;

const DEPARTMENTS = [
  { code: '01', name: 'Administration' },
  { code: '02', name: 'Mines' },
  { code: '03', name: 'Mechanical' },
  { code: '04', name: 'Electrical' },
  { code: '05', name: 'Instrument' },
  { code: '06', name: 'Process' },
  { code: '07', name: 'Quality Control & Lab' },
  { code: '08', name: 'Research & Development' },
  { code: '09', name: 'Environment' },
  { code: '10', name: 'Drawing' },
  { code: '11', name: 'Civil' },
  { code: '12', name: 'Water Supply' },
  { code: '13', name: 'Packing Plant' },
  { code: '15', name: 'Technical' },
  { code: '18', name: 'Energy Management' },
  { code: '19', name: 'Internal Audit' },
  { code: '20', name: 'Logistic' },
  { code: '21', name: 'Accounts' },
  { code: '22', name: 'Sales Accounts' },
] as const;

const SECTIONS = [
  { divisionCode: 'S1', departmentCode: '02', code: '03', name: 'Phase-II (Demo)' },
  { divisionCode: 'B9', departmentCode: '06', code: '01', name: 'Kiln Line-1 (Demo)' },
  { divisionCode: 'CC1', departmentCode: '04', code: '01', name: 'Plant Electrical (Demo)' },
] as const;

const STANDARDS = [
  { code: 'IMS', name: 'Integrated Management System (Demo)' },
  { code: 'EMS', name: 'Environmental Management System (Demo)' },
] as const;

// Category names and pyramid levels are demo defaults for the screenshot abbreviations.
const CATEGORIES = [
  { code: 'IMR', name: 'IMS Manual & Review', pyramidLevel: 1 },
  { code: 'OBJ', name: 'Objectives & Policies', pyramidLevel: 2 },
  { code: 'EMP', name: 'Environmental Management Program', pyramidLevel: 3 },
  { code: 'EAP', name: 'Emergency Action Plan', pyramidLevel: 3 },
  { code: 'OCP', name: 'Operational Control Procedure', pyramidLevel: 4 },
  { code: 'FOR', name: 'Format', pyramidLevel: 5 },
  { code: 'ROP', name: 'Record of Operation', pyramidLevel: 5 },
  { code: 'IEF', name: 'Infrastructure & Environment Form', pyramidLevel: 5 },
] as const;

const ISO_CLAUSES = [{ code: 'DEMO-ISO-1', name: 'ISO Clause (Demo)' }] as const;
const ISO_CLAUSE_SECTIONS = [
  {
    clauseCode: 'DEMO-ISO-1',
    code: 'DEMO-ISO-1.1',
    name: 'ISO Clause Section (Demo)',
  },
] as const;
const ISO_CLAUSE_SUB_SECTIONS = [
  {
    sectionCode: 'DEMO-ISO-1.1',
    code: 'DEMO-ISO-1.1.1',
    name: 'ISO Clause Sub Section (Demo)',
  },
] as const;

export async function seedMasterData(tx: Transaction<Database>): Promise<SeededMaster> {
  const divisionIds: Record<string, number> = {};
  for (const div of DIVISIONS) {
    await tx
      .insertInto('divisions')
      .values({
        code: div.code,
        name: div.name,
        latitude: div.latitude,
        longitude: div.longitude,
        is_active: true,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    const row = await tx
      .selectFrom('divisions')
      .select('id')
      .where('code', '=', div.code)
      .executeTakeFirstOrThrow();
    divisionIds[div.code] = toNum(row.id);
  }

  const departmentIds: Record<string, number> = {};
  for (const dept of DEPARTMENTS) {
    await tx
      .insertInto('departments')
      .values({ code: dept.code, name: dept.name, is_active: true })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    const row = await tx
      .selectFrom('departments')
      .select('id')
      .where('code', '=', dept.code)
      .executeTakeFirstOrThrow();
    departmentIds[dept.code] = toNum(row.id);
  }

  const sectionIds: Record<string, number> = {};
  for (const sec of SECTIONS) {
    const divisionId = divisionIds[sec.divisionCode] as number;
    const departmentId = departmentIds[sec.departmentCode] as number;
    await tx
      .insertInto('sections')
      .values({
        division_id: divisionId,
        department_id: departmentId,
        code: sec.code,
        name: sec.name,
        is_active: true,
      })
      .onConflict((oc) => oc.columns(['division_id', 'department_id', 'code']).doNothing())
      .execute();
    const row = await tx
      .selectFrom('sections')
      .select('id')
      .where('division_id', '=', String(divisionId))
      .where('department_id', '=', String(departmentId))
      .where('code', '=', sec.code)
      .executeTakeFirstOrThrow();
    sectionIds[`${sec.divisionCode}/${sec.departmentCode}/${sec.code}`] = toNum(row.id);
  }

  const standardIds: Record<string, number> = {};
  for (const std of STANDARDS) {
    await tx
      .insertInto('standards')
      .values({ code: std.code, name: std.name, is_active: true })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    const row = await tx
      .selectFrom('standards')
      .select('id')
      .where('code', '=', std.code)
      .executeTakeFirstOrThrow();
    standardIds[std.code] = toNum(row.id);
  }

  const categoryIds: Record<string, number> = {};
  for (const cat of CATEGORIES) {
    await tx
      .insertInto('categories')
      .values({
        code: cat.code,
        name: cat.name,
        pyramid_level: cat.pyramidLevel,
        is_active: true,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
    const row = await tx
      .selectFrom('categories')
      .select('id')
      .where('code', '=', cat.code)
      .executeTakeFirstOrThrow();
    categoryIds[cat.code] = toNum(row.id);
  }

  for (const clause of ISO_CLAUSES) {
    await tx
      .insertInto('iso_clauses')
      .values({ code: clause.code, name: clause.name, is_active: true })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
  }

  for (const section of ISO_CLAUSE_SECTIONS) {
    const clause = await tx
      .selectFrom('iso_clauses')
      .select('id')
      .where('code', '=', section.clauseCode)
      .executeTakeFirstOrThrow();
    await tx
      .insertInto('iso_clause_sections')
      .values({
        iso_clause_id: toNum(clause.id),
        code: section.code,
        name: section.name,
        is_active: true,
      })
      .onConflict((oc) => oc.columns(['iso_clause_id', 'code']).doNothing())
      .execute();
  }

  for (const subsection of ISO_CLAUSE_SUB_SECTIONS) {
    const section = await tx
      .selectFrom('iso_clause_sections')
      .select('id')
      .where('code', '=', subsection.sectionCode)
      .executeTakeFirstOrThrow();
    await tx
      .insertInto('iso_clause_sub_sections')
      .values({
        iso_clause_section_id: toNum(section.id),
        code: subsection.code,
        name: subsection.name,
        is_active: true,
      })
      .onConflict((oc) => oc.columns(['iso_clause_section_id', 'code']).doNothing())
      .execute();
  }

  return { divisionIds, departmentIds, sectionIds, standardIds, categoryIds };
}

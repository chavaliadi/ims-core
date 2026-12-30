import type {
  CategoryDto,
  DepartmentDto,
  DivisionDto,
  IsoClauseDto,
  IsoClauseSectionDto,
  IsoClauseSubSectionDto,
  LookupsQuery,
  LookupsResponseDto,
  MasterListQuery,
  SectionDto,
  StandardDto,
} from '@ims/shared';
import type { DbClient } from '../../db/client.js';
import { escapeLikePattern, toNullableNum, toNum, toOffset } from '../../lib/pagination.js';

export class MasterDataRepository {
  async getLookups(db: DbClient, query: LookupsQuery): Promise<LookupsResponseDto> {
    let sectionsQuery = db
      .selectFrom('sections')
      .select(['id', 'division_id', 'department_id', 'code', 'name'])
      .where('is_active', '=', true);

    if (query.divisionId !== undefined) {
      sectionsQuery = sectionsQuery.where('division_id', '=', String(query.divisionId));
    }
    if (query.departmentId !== undefined) {
      sectionsQuery = sectionsQuery.where('department_id', '=', String(query.departmentId));
    }

    const [
      divisions,
      departments,
      sections,
      standards,
      categories,
      isoClauses,
      isoClauseSections,
    ] = await Promise.all([
      db
        .selectFrom('divisions')
        .select(['id', 'code', 'name'])
        .where('is_active', '=', true)
        .orderBy('code', 'asc')
        .execute(),
      db
        .selectFrom('departments')
        .select(['id', 'code', 'name'])
        .where('is_active', '=', true)
        .orderBy('code', 'asc')
        .execute(),
      sectionsQuery.orderBy('code', 'asc').execute(),
      db
        .selectFrom('standards')
        .select(['id', 'code', 'name'])
        .where('is_active', '=', true)
        .orderBy('code', 'asc')
        .execute(),
      db
        .selectFrom('categories')
        .select(['id', 'code', 'name', 'pyramid_level'])
        .where('is_active', '=', true)
        .orderBy('pyramid_level', 'asc')
        .orderBy('code', 'asc')
        .execute(),
      db
        .selectFrom('iso_clauses')
        .select(['id', 'code', 'name'])
        .where('is_active', '=', true)
        .orderBy('code', 'asc')
        .execute(),
      db
        .selectFrom('iso_clause_sections as section')
        .innerJoin('iso_clauses as clause', 'clause.id', 'section.iso_clause_id')
        .select([
          'section.id',
          'section.code',
          'section.name',
          'clause.code as iso_clause_code',
        ])
        .where('section.is_active', '=', true)
        .orderBy('section.code', 'asc')
        .execute(),
    ]);

    return {
      divisions: divisions.map((d) => ({ id: toNum(d.id), code: d.code, name: d.name })),
      departments: departments.map((d) => ({ id: toNum(d.id), code: d.code, name: d.name })),
      sections: sections.map((s) => ({
        id: toNum(s.id),
        divisionId: toNum(s.division_id),
        departmentId: toNum(s.department_id),
        code: s.code,
        name: s.name,
      })),
      standards: standards.map((s) => ({ id: toNum(s.id), code: s.code, name: s.name })),
      categories: categories.map((c) => ({
        id: toNum(c.id),
        code: c.code,
        name: c.name,
        pyramidLevel: c.pyramid_level,
      })),
      isoClauses: isoClauses.map((c) => ({
        id: toNum(c.id),
        code: c.code,
        name: c.name,
      })),
      isoClauseSections: isoClauseSections.map((s) => ({
        id: toNum(s.id),
        code: s.code,
        name: s.name,
        isoClauseCode: s.iso_clause_code,
      })),
    };
  }

  async listDivisions(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: DivisionDto[]; total: number }> {
    let base = db.selectFrom('divisions');
    if (!query.includeInactive) base = base.where('is_active', '=', true);
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('code', 'ilike', p), eb('name', 'ilike', p)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select(['id', 'code', 'name', 'latitude', 'longitude', 'is_active', 'created_at'])
        .orderBy('code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        code: r.code,
        name: r.name,
        latitude: toNullableNum(r.latitude),
        longitude: toNullableNum(r.longitude),
        isActive: r.is_active,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findDivision(db: DbClient, id: number): Promise<DivisionDto | null> {
    const r = await db
      .selectFrom('divisions')
      .select(['id', 'code', 'name', 'latitude', 'longitude', 'is_active', 'created_at'])
      .where('id', '=', String(id))
      .executeTakeFirst();
    if (!r) return null;
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      latitude: toNullableNum(r.latitude),
      longitude: toNullableNum(r.longitude),
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async createDivision(
    db: DbClient,
    input: {
      code: string;
      name: string;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
    },
  ): Promise<DivisionDto> {
    const r = await db
      .insertInto('divisions')
      .values({
        code: input.code,
        name: input.name,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        is_active: input.isActive ?? true,
      })
      .returning(['id', 'code', 'name', 'latitude', 'longitude', 'is_active', 'created_at'])
      .executeTakeFirstOrThrow();
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      latitude: toNullableNum(r.latitude),
      longitude: toNullableNum(r.longitude),
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async updateDivision(
    db: DbClient,
    id: number,
    input: {
      code?: string;
      name?: string;
      latitude?: number | null;
      longitude?: number | null;
      isActive?: boolean;
    },
  ): Promise<DivisionDto> {
    const values: {
      code?: string;
      name?: string;
      latitude?: number | null;
      longitude?: number | null;
      is_active?: boolean;
    } = {};
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.latitude !== undefined) values.latitude = input.latitude;
    if (input.longitude !== undefined) values.longitude = input.longitude;
    if (input.isActive !== undefined) values.is_active = input.isActive;

    const r =
      Object.keys(values).length > 0
        ? await db
            .updateTable('divisions')
            .set(values)
            .where('id', '=', String(id))
            .returning(['id', 'code', 'name', 'latitude', 'longitude', 'is_active', 'created_at'])
            .executeTakeFirstOrThrow()
        : await db
            .selectFrom('divisions')
            .select(['id', 'code', 'name', 'latitude', 'longitude', 'is_active', 'created_at'])
            .where('id', '=', String(id))
            .executeTakeFirstOrThrow();

    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      latitude: toNullableNum(r.latitude),
      longitude: toNullableNum(r.longitude),
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async listDepartments(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: DepartmentDto[]; total: number }> {
    let base = db.selectFrom('departments');
    if (!query.includeInactive) base = base.where('is_active', '=', true);
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('code', 'ilike', p), eb('name', 'ilike', p)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select(['id', 'code', 'name', 'is_active', 'created_at'])
        .orderBy('code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        code: r.code,
        name: r.name,
        isActive: r.is_active,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findDepartment(db: DbClient, id: number): Promise<DepartmentDto | null> {
    const r = await db
      .selectFrom('departments')
      .select(['id', 'code', 'name', 'is_active', 'created_at'])
      .where('id', '=', String(id))
      .executeTakeFirst();
    if (!r) return null;
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async createDepartment(
    db: DbClient,
    input: { code: string; name: string; isActive?: boolean },
  ): Promise<DepartmentDto> {
    const r = await db
      .insertInto('departments')
      .values({ code: input.code, name: input.name, is_active: input.isActive ?? true })
      .returning(['id', 'code', 'name', 'is_active', 'created_at'])
      .executeTakeFirstOrThrow();
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async updateDepartment(
    db: DbClient,
    id: number,
    input: { code?: string; name?: string; isActive?: boolean },
  ): Promise<DepartmentDto> {
    const values: { code?: string; name?: string; is_active?: boolean } = {};
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;

    const r =
      Object.keys(values).length > 0
        ? await db
            .updateTable('departments')
            .set(values)
            .where('id', '=', String(id))
            .returning(['id', 'code', 'name', 'is_active', 'created_at'])
            .executeTakeFirstOrThrow()
        : await db
            .selectFrom('departments')
            .select(['id', 'code', 'name', 'is_active', 'created_at'])
            .where('id', '=', String(id))
            .executeTakeFirstOrThrow();

    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async listSections(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: SectionDto[]; total: number }> {
    let base = db
      .selectFrom('sections as s')
      .innerJoin('divisions as dv', 'dv.id', 's.division_id')
      .innerJoin('departments as d', 'd.id', 's.department_id');

    if (!query.includeInactive) base = base.where('s.is_active', '=', true);
    if (query.divisionId !== undefined) {
      base = base.where('s.division_id', '=', String(query.divisionId));
    }
    if (query.departmentId !== undefined) {
      base = base.where('s.department_id', '=', String(query.departmentId));
    }
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('s.code', 'ilike', p), eb('s.name', 'ilike', p)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          's.id',
          's.division_id',
          'dv.code as division_code',
          'dv.name as division_name',
          's.department_id',
          'd.code as department_code',
          'd.name as department_name',
          's.code',
          's.name',
          's.is_active',
          's.created_at',
        ])
        .orderBy('dv.code', 'asc')
        .orderBy('d.code', 'asc')
        .orderBy('s.code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        divisionId: toNum(r.division_id),
        divisionCode: r.division_code,
        divisionName: r.division_name,
        departmentId: toNum(r.department_id),
        departmentCode: r.department_code,
        departmentName: r.department_name,
        code: r.code,
        name: r.name,
        isActive: r.is_active,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findSection(db: DbClient, id: number): Promise<SectionDto | null> {
    const r = await db
      .selectFrom('sections as s')
      .innerJoin('divisions as dv', 'dv.id', 's.division_id')
      .innerJoin('departments as d', 'd.id', 's.department_id')
      .select([
        's.id',
        's.division_id',
        'dv.code as division_code',
        'dv.name as division_name',
        's.department_id',
        'd.code as department_code',
        'd.name as department_name',
        's.code',
        's.name',
        's.is_active',
        's.created_at',
      ])
      .where('s.id', '=', String(id))
      .executeTakeFirst();
    if (!r) return null;
    return {
      id: toNum(r.id),
      divisionId: toNum(r.division_id),
      divisionCode: r.division_code,
      divisionName: r.division_name,
      departmentId: toNum(r.department_id),
      departmentCode: r.department_code,
      departmentName: r.department_name,
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async createSection(
    db: DbClient,
    input: {
      divisionId: number;
      departmentId: number;
      code: string;
      name: string;
      isActive?: boolean;
    },
  ): Promise<number> {
    const r = await db
      .insertInto('sections')
      .values({
        division_id: input.divisionId,
        department_id: input.departmentId,
        code: input.code,
        name: input.name,
        is_active: input.isActive ?? true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(r.id);
  }

  async updateSection(
    db: DbClient,
    id: number,
    input: {
      divisionId?: number;
      departmentId?: number;
      code?: string;
      name?: string;
      isActive?: boolean;
    },
  ): Promise<void> {
    const values: {
      division_id?: number;
      department_id?: number;
      code?: string;
      name?: string;
      is_active?: boolean;
    } = {};
    if (input.divisionId !== undefined) values.division_id = input.divisionId;
    if (input.departmentId !== undefined) values.department_id = input.departmentId;
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;
    if (Object.keys(values).length === 0) return;

    await db.updateTable('sections').set(values).where('id', '=', String(id)).execute();
  }

  async listStandards(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: StandardDto[]; total: number }> {
    let base = db.selectFrom('standards');
    if (!query.includeInactive) base = base.where('is_active', '=', true);
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('code', 'ilike', p), eb('name', 'ilike', p)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select(['id', 'code', 'name', 'is_active', 'created_at'])
        .orderBy('code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        code: r.code,
        name: r.name,
        isActive: r.is_active,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findStandard(db: DbClient, id: number): Promise<StandardDto | null> {
    const r = await db
      .selectFrom('standards')
      .select(['id', 'code', 'name', 'is_active', 'created_at'])
      .where('id', '=', String(id))
      .executeTakeFirst();
    if (!r) return null;
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async createStandard(
    db: DbClient,
    input: { code: string; name: string; isActive?: boolean },
  ): Promise<StandardDto> {
    const r = await db
      .insertInto('standards')
      .values({ code: input.code, name: input.name, is_active: input.isActive ?? true })
      .returning(['id', 'code', 'name', 'is_active', 'created_at'])
      .executeTakeFirstOrThrow();
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async updateStandard(
    db: DbClient,
    id: number,
    input: { code?: string; name?: string; isActive?: boolean },
  ): Promise<StandardDto> {
    const values: { code?: string; name?: string; is_active?: boolean } = {};
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;

    const r =
      Object.keys(values).length > 0
        ? await db
            .updateTable('standards')
            .set(values)
            .where('id', '=', String(id))
            .returning(['id', 'code', 'name', 'is_active', 'created_at'])
            .executeTakeFirstOrThrow()
        : await db
            .selectFrom('standards')
            .select(['id', 'code', 'name', 'is_active', 'created_at'])
            .where('id', '=', String(id))
            .executeTakeFirstOrThrow();

    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async listCategories(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: CategoryDto[]; total: number }> {
    let base = db.selectFrom('categories');
    if (!query.includeInactive) base = base.where('is_active', '=', true);
    if (query.q) {
      const p = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('code', 'ilike', p), eb('name', 'ilike', p)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select(['id', 'code', 'name', 'pyramid_level', 'is_active', 'created_at'])
        .orderBy('pyramid_level', 'asc')
        .orderBy('code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((r) => ({
        id: toNum(r.id),
        code: r.code,
        name: r.name,
        pyramidLevel: r.pyramid_level,
        isActive: r.is_active,
        createdAt: r.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findCategory(db: DbClient, id: number): Promise<CategoryDto | null> {
    const r = await db
      .selectFrom('categories')
      .select(['id', 'code', 'name', 'pyramid_level', 'is_active', 'created_at'])
      .where('id', '=', String(id))
      .executeTakeFirst();
    if (!r) return null;
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      pyramidLevel: r.pyramid_level,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async createCategory(
    db: DbClient,
    input: { code: string; name: string; pyramidLevel?: number | null; isActive?: boolean },
  ): Promise<CategoryDto> {
    const r = await db
      .insertInto('categories')
      .values({
        code: input.code,
        name: input.name,
        pyramid_level: input.pyramidLevel ?? null,
        is_active: input.isActive ?? true,
      })
      .returning(['id', 'code', 'name', 'pyramid_level', 'is_active', 'created_at'])
      .executeTakeFirstOrThrow();
    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      pyramidLevel: r.pyramid_level,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async updateCategory(
    db: DbClient,
    id: number,
    input: { code?: string; name?: string; pyramidLevel?: number | null; isActive?: boolean },
  ): Promise<CategoryDto> {
    const values: {
      code?: string;
      name?: string;
      pyramid_level?: number | null;
      is_active?: boolean;
    } = {};
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.pyramidLevel !== undefined) values.pyramid_level = input.pyramidLevel;
    if (input.isActive !== undefined) values.is_active = input.isActive;

    const r =
      Object.keys(values).length > 0
        ? await db
            .updateTable('categories')
            .set(values)
            .where('id', '=', String(id))
            .returning(['id', 'code', 'name', 'pyramid_level', 'is_active', 'created_at'])
            .executeTakeFirstOrThrow()
        : await db
            .selectFrom('categories')
            .select(['id', 'code', 'name', 'pyramid_level', 'is_active', 'created_at'])
            .where('id', '=', String(id))
            .executeTakeFirstOrThrow();

    return {
      id: toNum(r.id),
      code: r.code,
      name: r.name,
      pyramidLevel: r.pyramid_level,
      isActive: r.is_active,
      createdAt: r.created_at.toISOString(),
    };
  }

  async listIsoClauses(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: IsoClauseDto[]; total: number }> {
    let base = db.selectFrom('iso_clauses');
    if (!query.includeInactive) base = base.where('is_active', '=', true);
    if (query.q) {
      const pattern = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) => eb.or([eb('code', 'ilike', pattern), eb('name', 'ilike', pattern)]));
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select(['id', 'code', 'name', 'is_active', 'created_at'])
        .orderBy('code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((row) => ({
        id: toNum(row.id),
        code: row.code,
        name: row.name,
        isActive: row.is_active,
        createdAt: row.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findIsoClause(db: DbClient, id: number): Promise<IsoClauseDto | null> {
    const row = await db
      .selectFrom('iso_clauses')
      .select(['id', 'code', 'name', 'is_active', 'created_at'])
      .where('id', '=', String(id))
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: toNum(row.id),
      code: row.code,
      name: row.name,
      isActive: row.is_active,
      createdAt: row.created_at.toISOString(),
    };
  }

  async createIsoClause(
    db: DbClient,
    input: { code: string; name: string; isActive?: boolean },
  ): Promise<number> {
    const row = await db
      .insertInto('iso_clauses')
      .values({ code: input.code, name: input.name, is_active: input.isActive ?? true })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async updateIsoClause(
    db: DbClient,
    id: number,
    input: { code?: string; name?: string; isActive?: boolean },
  ): Promise<void> {
    const values: { code?: string; name?: string; is_active?: boolean } = {};
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;
    if (Object.keys(values).length > 0) {
      await db.updateTable('iso_clauses').set(values).where('id', '=', String(id)).execute();
    }
  }

  async listIsoClauseSections(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: IsoClauseSectionDto[]; total: number }> {
    let base = db
      .selectFrom('iso_clause_sections as section')
      .innerJoin('iso_clauses as clause', 'clause.id', 'section.iso_clause_id');
    if (!query.includeInactive) base = base.where('section.is_active', '=', true);
    if (query.q) {
      const pattern = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([
          eb('section.code', 'ilike', pattern),
          eb('section.name', 'ilike', pattern),
          eb('clause.code', 'ilike', pattern),
          eb('clause.name', 'ilike', pattern),
        ]),
      );
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          'section.id',
          'section.iso_clause_id',
          'clause.code as clause_code',
          'clause.name as clause_name',
          'section.code',
          'section.name',
          'section.is_active',
          'section.created_at',
        ])
        .orderBy('clause.code', 'asc')
        .orderBy('section.code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((row) => ({
        id: toNum(row.id),
        isoClauseId: toNum(row.iso_clause_id),
        isoClauseCode: row.clause_code,
        isoClauseName: row.clause_name,
        code: row.code,
        name: row.name,
        isActive: row.is_active,
        createdAt: row.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findIsoClauseSection(db: DbClient, id: number): Promise<IsoClauseSectionDto | null> {
    const row = await db
      .selectFrom('iso_clause_sections as section')
      .innerJoin('iso_clauses as clause', 'clause.id', 'section.iso_clause_id')
      .select([
        'section.id',
        'section.iso_clause_id',
        'clause.code as clause_code',
        'clause.name as clause_name',
        'section.code',
        'section.name',
        'section.is_active',
        'section.created_at',
      ])
      .where('section.id', '=', String(id))
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: toNum(row.id),
      isoClauseId: toNum(row.iso_clause_id),
      isoClauseCode: row.clause_code,
      isoClauseName: row.clause_name,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
      createdAt: row.created_at.toISOString(),
    };
  }

  async createIsoClauseSection(
    db: DbClient,
    input: { isoClauseId: number; code: string; name: string; isActive?: boolean },
  ): Promise<number> {
    const row = await db
      .insertInto('iso_clause_sections')
      .values({
        iso_clause_id: input.isoClauseId,
        code: input.code,
        name: input.name,
        is_active: input.isActive ?? true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async updateIsoClauseSection(
    db: DbClient,
    id: number,
    input: { isoClauseId?: number; code?: string; name?: string; isActive?: boolean },
  ): Promise<void> {
    const values: {
      iso_clause_id?: number;
      code?: string;
      name?: string;
      is_active?: boolean;
    } = {};
    if (input.isoClauseId !== undefined) values.iso_clause_id = input.isoClauseId;
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;
    if (Object.keys(values).length > 0) {
      await db
        .updateTable('iso_clause_sections')
        .set(values)
        .where('id', '=', String(id))
        .execute();
    }
  }

  async findIsoClauseSectionParent(db: DbClient, id: number): Promise<number | null> {
    const row = await db
      .selectFrom('iso_clause_sections')
      .select('id')
      .where('id', '=', String(id))
      .executeTakeFirst();
    return row ? toNum(row.id) : null;
  }

  async listIsoClauseSubSections(
    db: DbClient,
    query: MasterListQuery,
  ): Promise<{ items: IsoClauseSubSectionDto[]; total: number }> {
    let base = db
      .selectFrom('iso_clause_sub_sections as subsection')
      .innerJoin(
        'iso_clause_sections as section',
        'section.id',
        'subsection.iso_clause_section_id',
      )
      .innerJoin('iso_clauses as clause', 'clause.id', 'section.iso_clause_id');
    if (!query.includeInactive) base = base.where('subsection.is_active', '=', true);
    if (query.q) {
      const pattern = `%${escapeLikePattern(query.q)}%`;
      base = base.where((eb) =>
        eb.or([
          eb('subsection.code', 'ilike', pattern),
          eb('subsection.name', 'ilike', pattern),
          eb('clause.code', 'ilike', pattern),
          eb('section.code', 'ilike', pattern),
          eb('section.name', 'ilike', pattern),
        ]),
      );
    }

    const [rows, totalRow] = await Promise.all([
      base
        .select([
          'subsection.id',
          'subsection.iso_clause_section_id',
          'clause.code as clause_code',
          'section.code as section_code',
          'section.name as section_name',
          'subsection.code',
          'subsection.name',
          'subsection.is_active',
          'subsection.created_at',
        ])
        .orderBy('section.code', 'asc')
        .orderBy('subsection.code', 'asc')
        .limit(query.pageSize)
        .offset(toOffset(query.page, query.pageSize))
        .execute(),
      base.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return {
      items: rows.map((row) => ({
        id: toNum(row.id),
        isoClauseSectionId: toNum(row.iso_clause_section_id),
        isoClauseCode: row.clause_code,
        isoClauseSectionCode: row.section_code,
        isoClauseSectionName: row.section_name,
        code: row.code,
        name: row.name,
        isActive: row.is_active,
        createdAt: row.created_at.toISOString(),
      })),
      total: toNum(totalRow.total),
    };
  }

  async findIsoClauseSubSection(
    db: DbClient,
    id: number,
  ): Promise<IsoClauseSubSectionDto | null> {
    const row = await db
      .selectFrom('iso_clause_sub_sections as subsection')
      .innerJoin(
        'iso_clause_sections as section',
        'section.id',
        'subsection.iso_clause_section_id',
      )
      .innerJoin('iso_clauses as clause', 'clause.id', 'section.iso_clause_id')
      .select([
        'subsection.id',
        'subsection.iso_clause_section_id',
        'clause.code as clause_code',
        'section.code as section_code',
        'section.name as section_name',
        'subsection.code',
        'subsection.name',
        'subsection.is_active',
        'subsection.created_at',
      ])
      .where('subsection.id', '=', String(id))
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: toNum(row.id),
      isoClauseSectionId: toNum(row.iso_clause_section_id),
      isoClauseCode: row.clause_code,
      isoClauseSectionCode: row.section_code,
      isoClauseSectionName: row.section_name,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
      createdAt: row.created_at.toISOString(),
    };
  }

  async createIsoClauseSubSection(
    db: DbClient,
    input: {
      isoClauseSectionId: number;
      code: string;
      name: string;
      isActive?: boolean;
    },
  ): Promise<number> {
    const row = await db
      .insertInto('iso_clause_sub_sections')
      .values({
        iso_clause_section_id: input.isoClauseSectionId,
        code: input.code,
        name: input.name,
        is_active: input.isActive ?? true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return toNum(row.id);
  }

  async updateIsoClauseSubSection(
    db: DbClient,
    id: number,
    input: {
      isoClauseSectionId?: number;
      code?: string;
      name?: string;
      isActive?: boolean;
    },
  ): Promise<void> {
    const values: {
      iso_clause_section_id?: number;
      code?: string;
      name?: string;
      is_active?: boolean;
    } = {};
    if (input.isoClauseSectionId !== undefined) {
      values.iso_clause_section_id = input.isoClauseSectionId;
    }
    if (input.code !== undefined) values.code = input.code;
    if (input.name !== undefined) values.name = input.name;
    if (input.isActive !== undefined) values.is_active = input.isActive;
    if (Object.keys(values).length > 0) {
      await db
        .updateTable('iso_clause_sub_sections')
        .set(values)
        .where('id', '=', String(id))
        .execute();
    }
  }
}

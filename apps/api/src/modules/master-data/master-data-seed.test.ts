import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedMasterData } from '../../../seeds/master.js';
import { createTestContext, truncateAllTables, type TestContext } from '../../../test/helpers.js';

describe('ISO clause demo seed', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await truncateAllTables(ctx.ownerPool);
  });

  it('seeds one linked Demo row at each ISO clause level', async () => {
    await ctx.appDb.db.transaction().execute((tx) => seedMasterData(tx));

    const result = await ctx.ownerPool.query<{
      clause_name: string;
      section_name: string;
      subsection_name: string;
    }>(`
      SELECT clause.name AS clause_name,
             section.name AS section_name,
             subsection.name AS subsection_name
      FROM iso_clauses AS clause
      JOIN iso_clause_sections AS section ON section.iso_clause_id = clause.id
      JOIN iso_clause_sub_sections AS subsection
        ON subsection.iso_clause_section_id = section.id
      WHERE clause.code = 'DEMO-ISO-1'
    `);

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.clause_name).toContain('(Demo)');
    expect(result.rows[0]?.section_name).toContain('(Demo)');
    expect(result.rows[0]?.subsection_name).toContain('(Demo)');
  });
});

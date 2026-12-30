import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type BasicOrgFixture,
  type TestContext,
} from '../../../test/helpers.js';

describe('master-data module', () => {
  let ctx: TestContext;
  let org: BasicOrgFixture;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  beforeEach(async () => {
    await truncateAllTables(ctx.ownerPool);
    org = await seedBasicOrg(ctx.ownerPool);
  });

  it('allows any signed-in user to read filtered lookups', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const res = await user.get(`/api/v1/lookups?divisionId=${org.divisionId}`);
    expect(res.status).toBe(200);
    expect(res.body.sections).toHaveLength(1);
    expect(res.body.sections[0].id).toBe(org.sectionId);
  });

  it('forbids non-admin access to setup master data routes', async () => {
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const res = await hod.post('/api/v1/setup/divisions').send({ code: 'X1', name: 'Denied' });
    expect(res.status).toBe(403);
  });

  it('creates, updates, and rejects duplicate master data codes', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');
    const created = await admin
      .post('/api/v1/setup/divisions')
      .send({ code: 'D9', name: 'New Plant', latitude: 25.5, longitude: 75.5 });
    expect(created.status).toBe(201);
    expect(created.body.code).toBe('D9');

    const dup = await admin
      .post('/api/v1/setup/divisions')
      .send({ code: 'D9', name: 'Duplicate Plant' });
    expect(dup.status).toBe(409);

    const updated = await admin
      .patch(`/api/v1/setup/divisions/${created.body.id}`)
      .send({ isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.isActive).toBe(false);
  });

  it('manages audited ISO clause levels with IMS Admin access and parent validation', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');
    const endpoints = [
      '/api/v1/setup/iso-clauses',
      '/api/v1/setup/iso-clause-sections',
      '/api/v1/setup/iso-clause-sub-sections',
    ];

    for (const endpoint of endpoints) {
      expect((await user.get(endpoint)).status).toBe(403);
      expect((await user.post(endpoint).send({ code: 'DENIED', name: 'Denied' })).status).toBe(403);
      expect((await user.patch(`${endpoint}/1`).send({ name: 'Denied' })).status).toBe(403);
    }

    const clause = await admin
      .post('/api/v1/setup/iso-clauses')
      .send({ code: 'ISO-A', name: 'Clause A (Demo)' });
    const secondClause = await admin
      .post('/api/v1/setup/iso-clauses')
      .send({ code: 'ISO-B', name: 'Clause B (Demo)' });
    expect(clause.status).toBe(201);
    expect(secondClause.status).toBe(201);

    const clauseSection = await admin
      .post('/api/v1/setup/iso-clause-sections')
      .send({ isoClauseId: clause.body.id, code: '4', name: 'Section A (Demo)' });
    expect(clauseSection.status).toBe(201);
    expect(clauseSection.body.isoClauseId).toBe(clause.body.id);
    expect(clauseSection.body.isoClauseCode).toBe('ISO-A');

    const clauseSubSection = await admin
      .post('/api/v1/setup/iso-clause-sub-sections')
      .send({
        isoClauseSectionId: clauseSection.body.id,
        code: '4.1',
        name: 'Sub-section A (Demo)',
      });
    expect(clauseSubSection.status).toBe(201);
    expect(clauseSubSection.body.isoClauseSectionId).toBe(clauseSection.body.id);
    expect(clauseSubSection.body.isoClauseCode).toBe('ISO-A');

    const invalidId = await admin
      .post('/api/v1/setup/iso-clause-sections')
      .send({ isoClauseId: -1, code: '5', name: 'Invalid Parent' });
    expect(invalidId.status).toBe(400);
    const missingParent = await admin
      .post('/api/v1/setup/iso-clause-sections')
      .send({ isoClauseId: 999999, code: '5', name: 'Missing Parent' });
    expect(missingParent.status).toBe(404);

    const duplicate = await admin
      .post('/api/v1/setup/iso-clauses')
      .send({ code: 'ISO-A', name: 'Duplicate Clause' });
    expect(duplicate.status).toBe(409);

    const updated = await admin
      .patch(`/api/v1/setup/iso-clause-sub-sections/${clauseSubSection.body.id}`)
      .send({ isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.isActive).toBe(false);

    const clausePage = await admin.get('/api/v1/setup/iso-clauses?page=2&pageSize=1');
    expect(clausePage.status).toBe(200);
    expect(clausePage.body.total).toBe(2);
    expect(clausePage.body.data[0].code).toBe('ISO-B');

    const sectionPage = await admin.get('/api/v1/setup/iso-clause-sections');
    expect(sectionPage.body.data[0].isoClauseId).toBe(clause.body.id);
    const subsectionPage = await admin.get(
      '/api/v1/setup/iso-clause-sub-sections?includeInactive=true',
    );
    expect(subsectionPage.body.data[0].isoClauseSectionId).toBe(clauseSection.body.id);
    expect(subsectionPage.body.data[0].isoClauseCode).toBe('ISO-A');

    const lookups = await admin.get('/api/v1/lookups');
    expect(lookups.body.isoClauses.map((row: { id: number }) => row.id)).toContain(clause.body.id);
    const sectionLookup = lookups.body.isoClauseSections.find(
      (row: { id: number }) => row.id === clauseSection.body.id,
    );
    expect(sectionLookup.isoClauseCode).toBe('ISO-A');

    const audits = await ctx.ownerPool.query<{ action: string }>(
      `SELECT action FROM audit_logs WHERE entity_id = ANY($1::text[])`,
      [[
        String(clause.body.id),
        String(clauseSection.body.id),
        String(clauseSubSection.body.id),
      ]],
    );
    expect(audits.rows.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        'SETUP_ISO_CLAUSE_CREATED',
        'SETUP_ISO_CLAUSE_SECTION_CREATED',
        'SETUP_ISO_CLAUSE_SUB_SECTION_CREATED',
        'SETUP_ISO_CLAUSE_SUB_SECTION_UPDATED',
      ]),
    );
  });
});

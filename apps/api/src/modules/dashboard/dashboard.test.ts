import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildPdfBuffer,
  createTestContext,
  newIdempotencyKey,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type BasicOrgFixture,
  type TestContext,
} from '../../../test/helpers.js';

describe('dashboard module', () => {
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

  it('returns accurate division and total counts plus pyramid and plants', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    // Publish 1 doc in S1
    const up = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Dashboard Published')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('DASH'), { filename: 'd.pdf', contentType: 'application/pdf' });
    const sub = await user
      .post(`/api/v1/documents/${up.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: up.body.revision.id, version: 1 });
    await hod.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 2 });
    await admin.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 3 });

    // Submit 1 pending doc in S1
    const up2 = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Dashboard Pending')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('PEND'), { filename: 'p.pdf', contentType: 'application/pdf' });
    await user
      .post(`/api/v1/documents/${up2.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: up2.body.revision.id, version: 1 });

    const other = await signInAs(ctx.app, 'other@test.local');
    const summaryOther = await other.get('/api/v1/dashboard/summary');
    expect(summaryOther.status).toBe(200);
    expect(summaryOther.body.approved).toEqual({ ownDivision: 0, total: 1 });
    expect(summaryOther.body.underReview).toEqual({ ownDivision: 0, total: 1 });
    expect(summaryOther.body.pyramid).toHaveLength(5);
    expect(summaryOther.body.pyramid[4].count).toBe(1);

    const plants = await other.get('/api/v1/dashboard/plants');
    expect(plants.status).toBe(200);
    expect(plants.body).toHaveLength(2);
    const s1 = plants.body.find((p: { code: string }) => p.code === 'S1');
    expect(s1.publishedCount).toBe(1);
    expect(s1.underReviewCount).toBe(1);
  });
});

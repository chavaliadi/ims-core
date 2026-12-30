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

describe('notifications module', () => {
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

  it('delivers unread notifications to mapped HOD and blocks others from marking them read', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const other = await signInAs(ctx.app, 'other@test.local');

    const upload = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Notify Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('NOTIFY'), { filename: 'n.pdf', contentType: 'application/pdf' });

    await user
      .post(`/api/v1/documents/${upload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: upload.body.revision.id, version: 1 });

    const listRes = await hod.get('/api/v1/notifications?unread=true');
    expect(listRes.status).toBe(200);
    expect(listRes.body.unreadCount).toBe(1);
    const notifId = listRes.body.data[0].id as number;

    // Another user cannot mark HOD's notification read
    expect((await other.post(`/api/v1/notifications/${notifId}/read`)).status).toBe(404);

    // Owner marks read
    expect((await hod.post(`/api/v1/notifications/${notifId}/read`)).status).toBe(204);
    const afterRead = await hod.get('/api/v1/notifications');
    expect(afterRead.body.unreadCount).toBe(0);

    // read-all returns 204 cleanly
    expect((await hod.post('/api/v1/notifications/read-all')).status).toBe(204);
  });
});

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
});

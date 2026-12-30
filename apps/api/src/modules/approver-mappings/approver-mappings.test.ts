import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type BasicOrgFixture,
  type TestContext,
} from '../../../test/helpers.js';

describe('approver-mappings module', () => {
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

  it('rejects HOD mapping without departmentId and MR mapping with departmentId', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');

    const badHod = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'HOD',
      userId: org.hodId,
      divisionId: org.otherDivisionId,
    });
    expect(badHod.status).toBe(400);

    const badMr = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'MR',
      userId: org.mrId,
      divisionId: org.otherDivisionId,
      departmentId: org.departmentId,
    });
    expect(badMr.status).toBe(400);
  });

  it('refuses mapping a user who does not hold the target role', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');
    const res = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'HOD',
      userId: org.userId,
      divisionId: org.divisionId,
      departmentId: org.departmentId,
    });
    expect(res.status).toBe(422);
  });

  it('creates, prevents active duplicate, deactivates, and reactivates a mapping', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');

    const created = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'MR',
      userId: org.mrId,
      divisionId: org.otherDivisionId,
    });
    expect(created.status).toBe(201);

    const dup = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'MR',
      userId: org.mrId,
      divisionId: org.otherDivisionId,
    });
    expect(dup.status).toBe(409);

    const deactivated = await admin.delete(`/api/v1/setup/approver-mappings/${created.body.id}`);
    expect(deactivated.status).toBe(204);

    const reactivated = await admin.post('/api/v1/setup/approver-mappings').send({
      level: 'MR',
      userId: org.mrId,
      divisionId: org.otherDivisionId,
    });
    expect(reactivated.status).toBe(201);
    expect(reactivated.body.id).toBe(created.body.id);
    expect(reactivated.body.isActive).toBe(true);
  });
});

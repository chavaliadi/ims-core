import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type BasicOrgFixture,
  type TestContext,
} from '../../../test/helpers.js';

describe('users setup module', () => {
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

  it('forbids non-admin access to /setup/users', async () => {
    const userAgent = await signInAs(ctx.app, 'user@test.local');
    const res = await userAgent.get('/api/v1/setup/users');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows IMS Admin to create, update, and deactivate a user with audit logs', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');

    const createRes = await admin.post('/api/v1/setup/users').send({
      email: 'newemp@test.local',
      fullName: 'New Employee',
      employeeCode: 'EMP-900',
      roles: ['USER', 'HOD'],
      sectionIds: [org.sectionId],
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.roles).toEqual(['HOD', 'USER']);
    expect(createRes.body.sectionIds).toEqual([org.sectionId]);

    const patchRes = await admin
      .patch(`/api/v1/setup/users/${createRes.body.id}`)
      .send({ isActive: false, roles: ['USER'] });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.isActive).toBe(false);
    expect(patchRes.body.roles).toEqual(['USER']);

    const auditRes = await ctx.ownerPool.query(
      `SELECT action FROM audit_logs WHERE entity_type = 'user' AND entity_id = $1 ORDER BY id ASC`,
      [String(createRes.body.id)],
    );
    expect(auditRes.rows.map((r) => r.action)).toEqual([
      'SETUP_USER_CREATED',
      'SETUP_USER_UPDATED',
    ]);
  });

  it('rejects unknown fields in user creation body', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');
    const res = await admin.post('/api/v1/setup/users').send({
      email: 'x@test.local',
      fullName: 'Bad Field',
      roles: ['USER'],
      sectionIds: [],
      extraField: 'nope',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});

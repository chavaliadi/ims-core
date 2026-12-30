import ExcelJS from 'exceljs';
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

describe('reports module', () => {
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

  it('matches xlsx row count to filtered JSON count and writes string cells only', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    // Create and publish 2 docs, one with formula-like title
    for (const title of ['=SUM(1,2) SAFETY RECORD', 'NORMAL RECORD']) {
      const up = await user
        .post('/api/v1/documents')
        .set('Idempotency-Key', newIdempotencyKey())
        .field('title', title)
        .field('sectionId', String(org.sectionId))
        .field('standardId', String(org.standardId))
        .field('categoryId', String(org.categoryId))
        .attach('file', buildPdfBuffer('RPT'), { filename: 'r.pdf', contentType: 'application/pdf' });
      const sub = await user
        .post(`/api/v1/documents/${up.body.id}/submit`)
        .set('Idempotency-Key', newIdempotencyKey())
        .send({ revisionId: up.body.revision.id, version: 1 });
      await hod.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 1 });
      await mr.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 2 });
      await admin.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 3 });
    }

    const jsonRes = await user.get('/api/v1/reports/approved?q=SAFETY');
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.total).toBe(1);
    expect(jsonRes.body.data[0].docNo).toBe(1);
    expect(jsonRes.body.data[0].divisionCode).toBe('S1');
    expect(jsonRes.body.data[0].revisionId).toBeGreaterThan(0);
    expect(jsonRes.body.data[0].mimeType).toBe('application/pdf');

    const xlsxRes = await user
      .get('/api/v1/reports/approved?q=SAFETY&format=xlsx')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['x-content-type-options']).toBe('nosniff');

    const wb = new ExcelJS.Workbook();
    const rawBody = xlsxRes.body as Buffer;
    const arrayBuffer = rawBody.buffer.slice(
      rawBody.byteOffset,
      rawBody.byteOffset + rawBody.byteLength,
    ) as ArrayBuffer;
    await wb.xlsx.load(arrayBuffer);
    const sheet = wb.worksheets[0];
    expect(sheet).toBeDefined();
    // 1 header row + 1 data row
    expect(sheet?.rowCount).toBe(jsonRes.body.total + 1);
    const titleCell = sheet?.getRow(2).getCell(2);
    expect(titleCell?.type).toBe(ExcelJS.ValueType.String);
    expect(titleCell?.value).toBe('=SUM(1,2) SAFETY RECORD');

    // Non-admin from B9 division sees 0 approved docs from S1 in own-division report
    const other = await signInAs(ctx.app, 'other@test.local');
    const otherReport = await other.get('/api/v1/reports/approved');
    expect(otherReport.status).toBe(200);
    expect(otherReport.body.total).toBe(0);
  });

  it('hides other users pending new-doc requests from regular users in pending report', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const up = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Private Pending Submission')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('PRIV'), { filename: 'p.pdf', contentType: 'application/pdf' });
    await user
      .post(`/api/v1/documents/${up.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: up.body.revision.id, version: 1 });

    // Second regular user in same division (created directly)
    const peerRes = await ctx.ownerPool.query<{ id: string }>(
      `INSERT INTO users (email, full_name, is_active) VALUES ('peer@test.local', 'Peer User', true) RETURNING id`,
    );
    const peerId = Number(peerRes.rows[0]?.id);
    await ctx.ownerPool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'USER')`, [
      peerId,
    ]);
    await ctx.ownerPool.query(
      `INSERT INTO user_assignments (user_id, section_id) VALUES ($1, $2)`,
      [peerId, org.sectionId],
    );

    const peer = await signInAs(ctx.app, 'peer@test.local');
    const peerPending = await peer.get('/api/v1/reports/pending');
    expect(peerPending.status).toBe(200);
    expect(peerPending.body.total).toBe(0);

    const ownerPending = await user.get('/api/v1/reports/pending');
    expect(ownerPending.body.total).toBe(1);
    expect(ownerPending.body.data[0].docNo).toBe(1);
    expect(ownerPending.body.data[0].divisionCode).toBe('S1');
    expect(ownerPending.body.data[0].revisionId).toBeGreaterThan(0);
    expect(ownerPending.body.data[0].mimeType).toBe('application/pdf');
  });

  it('hides deleted documents in deleted report from unrelated users in the same division', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    const up = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Private Deleted Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('DEL'), { filename: 'del.pdf', contentType: 'application/pdf' });
    const sub = await user
      .post(`/api/v1/documents/${up.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: up.body.revision.id, version: 1 });
    await hod.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 2 });
    await admin.post(`/api/v1/requests/${sub.body.requestId}/approve`).send({ version: 3 });

    const delReq = await user
      .post(`/api/v1/documents/${up.body.id}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Confidential audit removal' });
    await hod.post(`/api/v1/requests/${delReq.body.requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${delReq.body.requestId}/approve`).send({ version: 2 });
    await admin.post(`/api/v1/requests/${delReq.body.requestId}/approve`).send({ version: 3 });

    const peerRes = await ctx.ownerPool.query<{ id: string }>(
      `INSERT INTO users (email, full_name, is_active) VALUES ('delpeer@test.local', 'Del Peer', true) RETURNING id`,
    );
    const peerId = Number(peerRes.rows[0]?.id);
    await ctx.ownerPool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'USER')`, [
      peerId,
    ]);
    await ctx.ownerPool.query(
      `INSERT INTO user_assignments (user_id, section_id) VALUES ($1, $2)`,
      [peerId, org.sectionId],
    );

    const peer = await signInAs(ctx.app, 'delpeer@test.local');
    expect((await peer.get('/api/v1/reports/deleted')).body.total).toBe(0);
    const ownerDeleted = await user.get('/api/v1/reports/deleted');
    expect(ownerDeleted.body.total).toBe(1);
    expect(ownerDeleted.body.data[0].docNo).toBe(1);
    expect(ownerDeleted.body.data[0].divisionCode).toBe('S1');
    expect(ownerDeleted.body.data[0].revisionId).toBeGreaterThan(0);
    expect(ownerDeleted.body.data[0].mimeType).toBe('application/pdf');
    expect((await admin.get('/api/v1/reports/deleted')).body.total).toBe(1);
  });
});

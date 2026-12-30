import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildElfBuffer,
  buildPdfBuffer,
  buildXlsxBuffer,
  createTestContext,
  newIdempotencyKey,
  seedBasicOrg,
  signInAs,
  truncateAllTables,
  type BasicOrgFixture,
  type TestContext,
} from '../../../test/helpers.js';

describe('documents module', () => {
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

  it('assigns 20 unique sequential document numbers under 20 parallel creates', async () => {
    const pUserRes = await ctx.ownerPool.query<{ id: string }>(
      `INSERT INTO users (email, full_name, is_active) VALUES ('parallel@test.local', 'Parallel User', true) RETURNING id`,
    );
    const pUserId = Number(pUserRes.rows[0]?.id);
    await ctx.ownerPool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, 'USER')`, [
      pUserId,
    ]);
    await ctx.ownerPool.query(
      `INSERT INTO user_assignments (user_id, section_id) VALUES ($1, $2)`,
      [pUserId, org.sectionId],
    );

    const user = await signInAs(ctx.app, 'parallel@test.local');
    const pdf = buildPdfBuffer('PARALLEL');

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        user
          .post('/api/v1/documents')
          .set('Idempotency-Key', newIdempotencyKey())
          .field('title', `Parallel Document ${i + 1}`)
          .field('sectionId', String(org.sectionId))
          .field('standardId', String(org.standardId))
          .field('categoryId', String(org.categoryId))
          .attach('file', pdf, { filename: `doc-${i + 1}.pdf`, contentType: 'application/pdf' }),
      ),
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const baseCodes = new Set(responses.map((r) => r.body.baseCode as string));
    expect(baseCodes.size).toBe(20);
  });

  it('replays identical idempotency key and rejects reused key with different payload', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const pdf = buildPdfBuffer('IDEMPOTENT');
    const key = newIdempotencyKey();

    const first = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', key)
      .field('title', 'Idempotent Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', pdf, { filename: 'same.pdf', contentType: 'application/pdf' });
    expect(first.status).toBe(201);

    const replay = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', key)
      .field('title', 'Idempotent Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', pdf, { filename: 'same.pdf', contentType: 'application/pdf' });
    expect(replay.status).toBe(201);
    expect(replay.body.id).toBe(first.body.id);

    const conflict = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', key)
      .field('title', 'Different Title')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', pdf, { filename: 'same.pdf', contentType: 'application/pdf' });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('rejects renamed executable, mismatched extension, and unassigned section uploads', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');

    const elfRes = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Malware Disguised')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildElfBuffer(), { filename: 'fake.pdf', contentType: 'application/pdf' });
    expect(elfRes.status).toBe(415);
    expect(elfRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    const wrongExt = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'PDF Named XLSX')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer(), {
        filename: 'mismatch.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    expect(wrongExt.status).toBe(415);

    const wrongSection = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Wrong Section')
      .field('sectionId', String(org.otherSectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer(), { filename: 'ok.pdf', contentType: 'application/pdf' });
    expect(wrongSection.status).toBe(403);
    expect(wrongSection.body.error.code).toBe('SECTION_NOT_ASSIGNED');
  });

  it('blocks draft editing and submission after the owner loses the section assignment', async () => {
    const owner = await signInAs(ctx.app, 'user@test.local');
    const editUpload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Draft To Edit')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('EDIT'), { filename: 'edit.pdf', contentType: 'application/pdf' });
    const submitUpload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Draft To Submit')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('SUBMIT'), {
        filename: 'submit.pdf',
        contentType: 'application/pdf',
      });
    expect(editUpload.status).toBe(201);
    expect(submitUpload.status).toBe(201);

    await ctx.ownerPool.query(`DELETE FROM user_assignments WHERE user_id = $1 AND section_id = $2`, [
      org.userId,
      org.sectionId,
    ]);

    const detail = await owner.get(`/api/v1/documents/${editUpload.body.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.canEditDraft).toBe(false);
    expect(detail.body.canSubmitDraft).toBe(false);

    const edit = await owner
      .patch(
        `/api/v1/documents/${editUpload.body.id}/revisions/${editUpload.body.revision.id}`,
      )
      .send({ title: 'Should Be Blocked', version: 1 });
    expect(edit.status).toBe(403);
    expect(edit.body.error.code).toBe('SECTION_NOT_ASSIGNED');

    const submit = await owner
      .post(`/api/v1/documents/${submitUpload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: submitUpload.body.revision.id, version: 1 });
    expect(submit.status).toBe(403);
    expect(submit.body.error.code).toBe('SECTION_NOT_ASSIGNED');
  });

  it('allows an IMS Admin to edit and submit a draft without a section assignment', async () => {
    const admin = await signInAs(ctx.app, 'admin@test.local');
    const upload = await admin
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Admin Draft')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('ADMIN'), {
        filename: 'admin.pdf',
        contentType: 'application/pdf',
      });
    expect(upload.status).toBe(201);

    await ctx.ownerPool.query(`DELETE FROM user_assignments WHERE user_id = $1 AND section_id = $2`, [
      org.adminId,
      org.sectionId,
    ]);
    await ctx.ownerPool.query(
      `INSERT INTO user_roles (user_id, role) VALUES ($1, 'IMS_ADMIN')`,
      [org.otherUserId],
    );

    const edit = await admin
      .patch(`/api/v1/documents/${upload.body.id}/revisions/${upload.body.revision.id}`)
      .send({ title: 'Admin Draft Revised', version: 1 });
    expect(edit.status).toBe(200);

    const submit = await admin
      .post(`/api/v1/documents/${upload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: upload.body.revision.id, version: 2 });
    expect(submit.status).toBe(201);
  });

  it('prevents another user from seeing or downloading a draft via any route', async () => {
    const owner = await signInAs(ctx.app, 'user@test.local');
    const other = await signInAs(ctx.app, 'other@test.local');
    const otherHod = await signInAs(ctx.app, 'otherhod@test.local');

    const upload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Confidential Draft')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('SECRET DRAFT'), {
        filename: 'secret.pdf',
        contentType: 'application/pdf',
      });
    expect(upload.status).toBe(201);
    const docId = upload.body.id as number;
    const revId = upload.body.revision.id as number;

    // Owner can read draft and download file.
    expect((await owner.get(`/api/v1/documents/${docId}`)).status).toBe(200);
    expect((await owner.get(`/api/v1/documents/${docId}/revisions/${revId}/file`)).status).toBe(200);

    // Unrelated user cannot see it in list, detail, file download, edit, or submit.
    const otherList = await other.get('/api/v1/documents?status=DRAFT');
    expect(otherList.status).toBe(200);
    expect(otherList.body.data).toHaveLength(0);

    expect((await other.get(`/api/v1/documents/${docId}`)).status).toBe(404);
    expect((await other.get(`/api/v1/documents/${docId}/revisions/${revId}/file`)).status).toBe(404);
    expect(
      (
        await other
          .patch(`/api/v1/documents/${docId}/revisions/${revId}`)
          .send({ title: 'Tampered', version: 1 })
      ).status,
    ).toBe(404);
    expect(
      (
        await other
          .post(`/api/v1/documents/${docId}/submit`)
          .set('Idempotency-Key', newIdempotencyKey())
          .send({ revisionId: revId, version: 1 })
      ).status,
    ).toBe(404);

    // HOD of another department/division also cannot see or download it.
    expect((await otherHod.get(`/api/v1/documents/${docId}`)).status).toBe(404);
    expect((await otherHod.get(`/api/v1/documents/${docId}/revisions/${revId}/file`)).status).toBe(
      404,
    );
  });

  it('lists all statuses while preserving draft visibility rules', async () => {
    const owner = await signInAs(ctx.app, 'user@test.local');
    const other = await signInAs(ctx.app, 'other@test.local');
    const upload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Visible Draft')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('VISIBLE DRAFT'), {
        filename: 'visible.pdf',
        contentType: 'application/pdf',
      });
    expect(upload.status).toBe(201);

    const submittedUpload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Visible Review')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('VISIBLE REVIEW'), {
        filename: 'review.pdf',
        contentType: 'application/pdf',
      });
    expect(submittedUpload.status).toBe(201);
    const submit = await owner
      .post(`/api/v1/documents/${submittedUpload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({
        revisionId: submittedUpload.body.revision.id,
        version: submittedUpload.body.revision.version,
      });
    expect(submit.status).toBe(201);

    const ownerAll = await owner.get('/api/v1/documents?status=ALL');
    expect(ownerAll.status).toBe(200);
    expect(ownerAll.body.data.map((item: { id: number }) => item.id)).toContain(upload.body.id);
    expect(ownerAll.body.data.map((item: { id: number }) => item.id)).toContain(
      submittedUpload.body.id,
    );
    const visibleStatusRows = await Promise.all(
      ['PUBLISHED', 'UNDER_REVIEW', 'DRAFT', 'REJECTED', 'DELETED'].map((status) =>
        owner.get(`/api/v1/documents?status=${status}`),
      ),
    );
    const expectedRows = visibleStatusRows.flatMap((response) =>
      (response.body.data as Array<{ id: number; revision: { id: number } }>).map((item) => ({
        id: item.id,
        revisionId: item.revision.id,
      })),
    );
    const actualRows = (
      ownerAll.body.data as Array<{ id: number; revision: { id: number } }>
    ).map((item) => ({
      id: item.id,
      revisionId: item.revision.id,
    }));
    const sortRows = (rows: Array<{ id: number; revisionId: number }>) =>
      rows.sort((left, right) => left.id - right.id || left.revisionId - right.revisionId);
    expect(sortRows(actualRows)).toEqual(sortRows(expectedRows));

    const otherAll = await other.get('/api/v1/documents?status=ALL');
    expect(otherAll.status).toBe(200);
    expect(otherAll.body.data.map((item: { id: number }) => item.id)).not.toContain(upload.body.id);
  });

  it('forces safe download headers: PDF inline/attachment, XLSX always attachment', async () => {
    const owner = await signInAs(ctx.app, 'user@test.local');
    const xlsxBuffer = await buildXlsxBuffer('Safe Sheet');

    const pdfUpload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Inline PDF')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('INLINE'), {
        filename: 'guide.pdf',
        contentType: 'application/pdf',
      });
    const pdfRes = await owner.get(
      `/api/v1/documents/${pdfUpload.body.id}/revisions/${pdfUpload.body.revision.id}/file?disposition=inline`,
    );
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['x-content-type-options']).toBe('nosniff');
    expect(pdfRes.headers['content-disposition']).toMatch(/^inline;/);

    const xlsxUpload = await owner
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Download XLSX')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', xlsxBuffer, {
        filename: 'checklist.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    expect(xlsxUpload.status).toBe(201);

    const xlsxRes = await owner.get(
      `/api/v1/documents/${xlsxUpload.body.id}/revisions/${xlsxUpload.body.revision.id}/file?disposition=inline`,
    );
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['x-content-type-options']).toBe('nosniff');
    expect(xlsxRes.headers['content-disposition']).toMatch(/^attachment;/);
  });

  it('prevents ims_app from updating, deleting, or truncating audit_logs', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Audit Guard Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('AUDIT'), { filename: 'a.pdf', contentType: 'application/pdf' });

    await expect(
      ctx.appDb.pool.query(`UPDATE audit_logs SET action = 'TAMPERED'`),
    ).rejects.toThrow(/permission denied/i);

    await expect(ctx.appDb.pool.query(`DELETE FROM audit_logs`)).rejects.toThrow(
      /permission denied/i,
    );

    await expect(ctx.appDb.pool.query(`TRUNCATE TABLE audit_logs`)).rejects.toThrow(
      /permission denied/i,
    );
  });

  it('refuses submit with 422 NO_APPROVER_MAPPED when MR mapping is missing', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    await ctx.ownerPool.query(
      `UPDATE approver_mappings SET is_active = false WHERE level = 'MR' AND division_id = $1`,
      [org.divisionId],
    );

    const upload = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'No MR Doc')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('NOMR'), { filename: 'nomr.pdf', contentType: 'application/pdf' });

    const submit = await user
      .post(`/api/v1/documents/${upload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: upload.body.revision.id, version: 1 });

    expect(submit.status).toBe(422);
    expect(submit.body.error.code).toBe('NO_APPROVER_MAPPED');
    expect(submit.body.error.details[0].level).toBe('MR');
  });

  it('rejects null-byte upload filenames with 400 INVALID_FILE instead of 500', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const res = await user
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Null Byte Filename')
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer('NB'), {
        filename: 'evil.exe\x00.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE');
  });
});

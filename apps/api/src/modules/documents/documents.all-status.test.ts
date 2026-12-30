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

describe('documents ALL status visibility', () => {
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

  it('matches each users visible status union across paged results', async () => {
    const owner = await signInAs(ctx.app, 'user@test.local');
    const other = await signInAs(ctx.app, 'other@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    const publish = async (title: string) => {
      const upload = await owner
        .post('/api/v1/documents')
        .set('Idempotency-Key', newIdempotencyKey())
        .field('title', title)
        .field('sectionId', String(org.sectionId))
        .field('standardId', String(org.standardId))
        .field('categoryId', String(org.categoryId))
        .attach('file', buildPdfBuffer(title), {
          filename: 'published.pdf',
          contentType: 'application/pdf',
        });
      expect(upload.status).toBe(201);

      const submit = await owner
        .post(`/api/v1/documents/${upload.body.id}/submit`)
        .set('Idempotency-Key', newIdempotencyKey())
        .send({ revisionId: upload.body.revision.id, version: 1 });
      expect(submit.status).toBe(201);
      expect(
        (
          await hod
            .post(`/api/v1/requests/${submit.body.requestId}/approve`)
            .send({ version: 1 })
        ).status,
      ).toBe(200);
      expect(
        (
          await mr
            .post(`/api/v1/requests/${submit.body.requestId}/approve`)
            .send({ version: 2 })
        ).status,
      ).toBe(200);
      expect(
        (
          await admin
            .post(`/api/v1/requests/${submit.body.requestId}/approve`)
            .send({ version: 3 })
        ).status,
      ).toBe(200);
      return upload.body.id as number;
    };

    const draftDocumentId = await publish('Published with draft amendment');
    const draftAmendment = await owner
      .post(`/api/v1/documents/${draftDocumentId}/amendments`)
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Private draft amendment')
      .field('reason', 'Update')
      .attach('file', buildPdfBuffer('DRAFT'), {
        filename: 'draft.pdf',
        contentType: 'application/pdf',
      });
    expect(draftAmendment.status).toBe(201);

    const pendingDocumentId = await publish('Published with pending amendment');
    const pendingAmendment = await owner
      .post(`/api/v1/documents/${pendingDocumentId}/amendments`)
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Pending amendment')
      .field('reason', 'Update')
      .attach('file', buildPdfBuffer('PENDING'), {
        filename: 'pending.pdf',
        contentType: 'application/pdf',
      });
    const pendingSubmit = await owner
      .post(`/api/v1/documents/${pendingDocumentId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: pendingAmendment.body.revision.id, version: 1 });
    expect(pendingSubmit.status).toBe(201);

    const rejectedDocumentId = await publish('Published with rejected amendment');
    const rejectedAmendment = await owner
      .post(`/api/v1/documents/${rejectedDocumentId}/amendments`)
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Rejected amendment')
      .field('reason', 'Update')
      .attach('file', buildPdfBuffer('REJECTED'), {
        filename: 'rejected.pdf',
        contentType: 'application/pdf',
      });
    const rejectedSubmit = await owner
      .post(`/api/v1/documents/${rejectedDocumentId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: rejectedAmendment.body.revision.id, version: 1 });
    expect(rejectedSubmit.status).toBe(201);
    expect(
      (
        await hod
          .post(`/api/v1/requests/${rejectedSubmit.body.requestId}/reject`)
          .send({ version: 1, remarks: 'Needs changes' })
      ).status,
    ).toBe(200);

    const deletedDocumentId = await publish('Deleted published document');
    await ctx.ownerPool.query(
      `UPDATE documents SET state = 'DELETED', deleted_at = now() WHERE id = $1`,
      [deletedDocumentId],
    );

    const statuses = ['PUBLISHED', 'UNDER_REVIEW', 'DRAFT', 'REJECTED', 'DELETED'];
    const agents = [
      { name: 'unrelated user', agent: other },
      { name: 'owner', agent: owner },
      { name: 'HOD', agent: hod },
      { name: 'MR', agent: mr },
      { name: 'IMS Admin', agent: admin },
    ];
    const sortRows = (rows: Array<{ id: number; revisionId: number }>) =>
      rows.sort((left, right) => left.id - right.id || left.revisionId - right.revisionId);

    for (const { name, agent } of agents) {
      const collectRows = async (status: string) => {
        const rows: Array<{ id: number; revision: { id: number } }> = [];
        let total = 0;
        for (let page = 1; ; page += 1) {
          const response = await agent.get(
            `/api/v1/documents?status=${status}&page=${page}&pageSize=2`,
          );
          expect(response.status).toBe(200);
          if (page === 1) total = response.body.total as number;
          expect(response.body.total).toBe(total);
          rows.push(...(response.body.data as Array<{ id: number; revision: { id: number } }>));
          if (rows.length >= total) break;
        }
        expect(rows).toHaveLength(total);
        return rows.map((item) => ({ id: item.id, revisionId: item.revision.id }));
      };

      const expectedRows = sortRows(
        (await Promise.all(statuses.map((status) => collectRows(status)))).flat(),
      );
      const actualRows = sortRows(await collectRows('ALL'));
      expect(actualRows, `ALL rows for ${name}`).toEqual(expectedRows);

      if (name === 'unrelated user') {
        const visiblePublishedRows = await other.get(
          '/api/v1/documents?status=ALL&pageSize=100',
        );
        expect(visiblePublishedRows.body.total).toBe(expectedRows.length);
        for (const item of visiblePublishedRows.body.data as Array<{
          revision: { status: string };
          openRequest: unknown;
        }>) {
          expect(item.revision.status).toBe('APPROVED');
          expect(item.openRequest).toBeNull();
        }
      }
    }
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

describe('requests approval state machine', () => {
  let ctx: TestContext;
  let org: BasicOrgFixture;

  beforeEach(async () => {
    ctx = await createTestContext();
    await truncateAllTables(ctx.ownerPool);
    org = await seedBasicOrg(ctx.ownerPool);
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function uploadAndSubmit(agentEmail: string, title = 'Controlled SOP') {
    const agent = await signInAs(ctx.app, agentEmail);
    const upload = await agent
      .post('/api/v1/documents')
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', title)
      .field('sectionId', String(org.sectionId))
      .field('standardId', String(org.standardId))
      .field('categoryId', String(org.categoryId))
      .attach('file', buildPdfBuffer(title), { filename: 'sop.pdf', contentType: 'application/pdf' });
    expect(upload.status).toBe(201);

    const submit = await agent
      .post(`/api/v1/documents/${upload.body.id}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: upload.body.revision.id, version: upload.body.revision.version });
    expect(submit.status).toBe(201);
    return {
      agent,
      docId: upload.body.id as number,
      revId: upload.body.revision.id as number,
      requestId: submit.body.requestId as number,
      version: submit.body.version as number,
    };
  }

  it('runs full upload -> HOD -> MR -> IMS Admin -> published, then amendment and deletion', async () => {
    const { agent: user, docId, revId, requestId } = await uploadAndSubmit('user@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    // Wrong level cannot skip ahead
    const skipAttempt = await mr
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 1, remarks: 'Skip' });
    expect(skipAttempt.status).toBe(403);

    const a1 = await hod
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 1, remarks: 'HOD OK' });
    expect(a1.status).toBe(200);
    expect(a1.body.status).toBe('PENDING_MR');
    expect(a1.body.version).toBe(2);

    const a2 = await mr
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 2, remarks: 'MR OK' });
    expect(a2.status).toBe(200);
    expect(a2.body.status).toBe('PENDING_IMS');
    expect(a2.body.version).toBe(3);

    const a3 = await admin
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 3, remarks: 'Published' });
    expect(a3.status).toBe(200);
    expect(a3.body.status).toBe('APPROVED');
    expect(a3.body.document.state).toBe('PUBLISHED');
    expect(a3.body.document.currentRevisionId).toBe(revId);

    // Terminal request cannot be approved again
    const repeat = await admin
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 4, remarks: 'Again' });
    expect(repeat.status).toBe(409);
    expect(repeat.body.error.code).toBe('STALE_VERSION');

    // Amendment increments revisionNo while keeping issueNo
    const amend = await user
      .post(`/api/v1/documents/${docId}/amendments`)
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Controlled SOP Rev 2')
      .field('reason', 'Updated safety steps')
      .attach('file', buildPdfBuffer('REV2'), { filename: 'rev2.pdf', contentType: 'application/pdf' });
    expect(amend.status).toBe(201);
    expect(amend.body.revision.issueNo).toBe(1);
    expect(amend.body.revision.revisionNo).toBe(2);

    // Unrelated user cannot see or download the amendment draft even though doc is PUBLISHED
    const other = await signInAs(ctx.app, 'other@test.local');
    const otherDetail = await other.get(`/api/v1/documents/${docId}`);
    expect(otherDetail.status).toBe(200);
    expect(otherDetail.body.revisions).toHaveLength(1);
    expect(otherDetail.body.revisions[0].id).toBe(revId);
    expect(
      (await other.get(`/api/v1/documents/${docId}/revisions/${amend.body.revision.id}/file`)).status,
    ).toBe(404);

    // Submit and publish amendment -> old revision becomes SUPERSEDED
    const subAmend = await user
      .post(`/api/v1/documents/${docId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: amend.body.revision.id, version: 1 });
    expect(subAmend.status).toBe(201);

    await hod.post(`/api/v1/requests/${subAmend.body.requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${subAmend.body.requestId}/approve`).send({ version: 2 });
    const pubAmend = await admin
      .post(`/api/v1/requests/${subAmend.body.requestId}/approve`)
      .send({ version: 3 });
    expect(pubAmend.status).toBe(200);
    expect(pubAmend.body.document.currentRevisionId).toBe(amend.body.revision.id);

    const detailAfterAmend = await user.get(`/api/v1/documents/${docId}`);
    const oldRev = detailAfterAmend.body.revisions.find((r: { id: number }) => r.id === revId);
    expect(oldRev.status).toBe('SUPERSEDED');

    // Deletion request: blank reason rejected with 422
    const badDel = await user
      .post(`/api/v1/documents/${docId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: '   ' });
    expect(badDel.status).toBe(422);
    expect(badDel.body.error.code).toBe('REASON_REQUIRED');

    // Valid deletion request -> rejected keeps doc PUBLISHED
    const delReq1 = await user
      .post(`/api/v1/documents/${docId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Obsolete format' });
    expect(delReq1.status).toBe(201);

    // Duplicate open request rejected
    const dupDel = await user
      .post(`/api/v1/documents/${docId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Second try' });
    expect(dupDel.status).toBe(409);
    expect(dupDel.body.error.code).toBe('OPEN_REQUEST_EXISTS');

    const rejDel = await hod
      .post(`/api/v1/requests/${delReq1.body.requestId}/reject`)
      .send({ version: 1, remarks: 'Still in active use' });
    expect(rejDel.status).toBe(200);
    expect(rejDel.body.revision.status).toBe('APPROVED');

    const afterRej = await user.get(`/api/v1/documents/${docId}`);
    expect(afterRej.body.state).toBe('PUBLISHED');

    // Second deletion request approved all the way -> DELETED, files kept
    const delReq2 = await user
      .post(`/api/v1/documents/${docId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Replaced by consolidated register' });
    await hod.post(`/api/v1/requests/${delReq2.body.requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${delReq2.body.requestId}/approve`).send({ version: 2 });
    const finalDel = await admin
      .post(`/api/v1/requests/${delReq2.body.requestId}/approve`)
      .send({ version: 3 });
    expect(finalDel.status).toBe(200);
    expect(finalDel.body.document.state).toBe('DELETED');

    const keptFile = await admin.get(
      `/api/v1/documents/${docId}/revisions/${amend.body.revision.id}/file`,
    );
    expect(keptFile.status).toBe(200);
  });

  it('allows only one winner on two simultaneous approvals (one 200, one 409)', async () => {
    const { requestId } = await uploadAndSubmit('user@test.local', 'Race Condition Doc');
    const hod1 = await signInAs(ctx.app, 'hod@test.local');
    const hod2 = await signInAs(ctx.app, 'hod2@test.local');

    const [r1, r2] = await Promise.all([
      hod1.post(`/api/v1/requests/${requestId}/approve`).send({ version: 1, remarks: 'HOD1' }),
      hod2.post(`/api/v1/requests/${requestId}/approve`).send({ version: 1, remarks: 'HOD2' }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(loser.body.error.code).toBe('STALE_VERSION');
  });

  it('refuses self-approval and unmapped approvers', async () => {
    // HOD uploads a document; second HOD exists so submit succeeds.
    const { agent: hod, requestId } = await uploadAndSubmit('hod@test.local', 'Self Approval Test');
    const selfApprove = await hod
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 1, remarks: 'Self OK' });
    expect(selfApprove.status).toBe(403);
    expect(selfApprove.body.error.code).toBe('SELF_APPROVAL_NOT_ALLOWED');

    // HOD mapped to B9/Process cannot see or probe S1/Mines request (404 regardless of version).
    const otherHod = await signInAs(ctx.app, 'otherhod@test.local');
    const unmappedMatch = await otherHod
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 1, remarks: 'Wrong dept' });
    expect(unmappedMatch.status).toBe(404);
    const unmappedStale = await otherHod
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 99, remarks: 'Probe version' });
    expect(unmappedStale.status).toBe(404);

    // MR mapped to S1 cannot approve at PENDING_HOD stage (403 FORBIDDEN).
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const wrongStage = await mr
      .post(`/api/v1/requests/${requestId}/approve`)
      .send({ version: 1, remarks: 'Too early' });
    expect(wrongStage.status).toBe(403);
    expect(wrongStage.body.error.code).toBe('FORBIDDEN');

    // Blank zero-width-space rejection remarks rejected with 422 REMARKS_REQUIRED.
    const hod2 = await signInAs(ctx.app, 'hod2@test.local');
    const zwspReject = await hod2
      .post(`/api/v1/requests/${requestId}/reject`)
      .send({ version: 1, remarks: '\u200B  \uFEFF' });
    expect(zwspReject.status).toBe(422);
    expect(zwspReject.body.error.code).toBe('REMARKS_REQUIRED');
  });

  it('blocks deletion while draft exists, hides pending deletion from outsiders, and blocks deactivated dept approval', async () => {
    const user = await signInAs(ctx.app, 'user@test.local');
    const other = await signInAs(ctx.app, 'other@test.local');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    const admin = await signInAs(ctx.app, 'admin@test.local');

    // Publish doc.
    const { docId, requestId } = await uploadAndSubmit('user@test.local', 'Deletion Guard Doc');
    await hod.post(`/api/v1/requests/${requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${requestId}/approve`).send({ version: 2 });
    await admin.post(`/api/v1/requests/${requestId}/approve`).send({ version: 3 });

    // Create amendment draft -> deletion request must be blocked with 409.
    const amend = await user
      .post(`/api/v1/documents/${docId}/amendments`)
      .set('Idempotency-Key', newIdempotencyKey())
      .field('title', 'Pending Draft Amendment')
      .field('reason', 'Draft change')
      .attach('file', buildPdfBuffer('AMD'), { filename: 'amd.pdf', contentType: 'application/pdf' });
    expect(amend.status).toBe(201);

    const blockedDel = await user
      .post(`/api/v1/documents/${docId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Try delete while draft exists' });
    expect(blockedDel.status).toBe(409);

    // Submit amendment -> edit during open request must be blocked; outsider sees openRequest: null.
    const subAmend = await user
      .post(`/api/v1/documents/${docId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: amend.body.revision.id, version: 1 });
    expect(subAmend.status).toBe(201);

    const editDuringReview = await user
      .patch(`/api/v1/documents/${docId}/revisions/${amend.body.revision.id}`)
      .send({ title: 'Edited In Review', version: 2 });
    expect(editDuringReview.status).toBe(409);

    const otherList = await other.get('/api/v1/documents?status=PUBLISHED');
    const publishedItem = otherList.body.data.find((d: { id: number }) => d.id === docId);
    expect(publishedItem.openRequest).toBeNull();

    // Reject amendment so no unfinished request blocks, then create deletion request and check visibility.
    await hod
      .post(`/api/v1/requests/${subAmend.body.requestId}/reject`)
      .send({ version: 1, remarks: 'Drop amendment' });

    // Simulate deleted state directly via owner pool and verify submit cannot resurrect it.
    await ctx.ownerPool.query(
      `UPDATE documents SET state = 'DELETED', deleted_at = now() WHERE id = $1`,
      [docId],
    );
    const resurrect = await user
      .post(`/api/v1/documents/${docId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: amend.body.revision.id, version: 3 });
    expect(resurrect.status).toBe(409);
    expect(resurrect.body.error.code).toBe('INVALID_STATE_TRANSITION');

    // Separate published doc with pending deletion request: invisible to unrelated user across all routes.
    const { docId: delDocId, requestId: pubReqId } = await uploadAndSubmit(
      'user@test.local',
      'Secret Deletion Target',
    );
    await hod.post(`/api/v1/requests/${pubReqId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${pubReqId}/approve`).send({ version: 2 });
    await admin.post(`/api/v1/requests/${pubReqId}/approve`).send({ version: 3 });

    const delReq = await user
      .post(`/api/v1/documents/${delDocId}/deletion-requests`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ reason: 'Confidential regulatory reason' });
    expect(delReq.status).toBe(201);

    const otherDetail = await other.get(`/api/v1/documents/${delDocId}`);
    expect(otherDetail.status).toBe(200);
    expect(otherDetail.body.openRequestId).toBeNull();
    expect(
      otherDetail.body.requests.some((r: { type: string }) => r.type === 'DELETION'),
    ).toBe(false);
    expect((await other.get('/api/v1/documents?status=UNDER_REVIEW')).body.total).toBe(0);
    expect((await other.get('/api/v1/reports/pending')).body.total).toBe(0);

    // Deactivating the department blocks both detail GET and approve POST consistently.
    await admin.patch(`/api/v1/setup/departments/${org.departmentId}`).send({ isActive: false });
    expect((await hod.get(`/api/v1/requests/${delReq.body.requestId}`)).status).toBe(404);
    expect(
      (await hod.post(`/api/v1/requests/${delReq.body.requestId}/approve`).send({ version: 1 }))
        .status,
    ).toBe(404);
  });

  it('re-checks IMS_ADMIN active role inside the decision transaction against TOCTOU revocation', async () => {
    const { requestId } = await uploadAndSubmit('user@test.local', 'Admin TOCTOU Doc');
    const hod = await signInAs(ctx.app, 'hod@test.local');
    const mr = await signInAs(ctx.app, 'mr@test.local');
    await hod.post(`/api/v1/requests/${requestId}/approve`).send({ version: 1 });
    await mr.post(`/api/v1/requests/${requestId}/approve`).send({ version: 2 });

    // Direct call simulating a stale CurrentUser loaded before role revocation.
    const { ApproverMappingsRepository } = await import('../approver-mappings/approver-mappings.repository.js');
    const { NotificationsRepository } = await import('../notifications/notifications.repository.js');
    const { RequestsRepository } = await import('./requests.repository.js');
    const { RequestsService } = await import('./requests.service.js');
    const { AuthRepository } = await import('../auth/auth.repository.js');

    const authRepo = new AuthRepository();
    const staleAdmin = await authRepo.loadCurrentUser(ctx.appDb.db, org.adminId);
    expect(staleAdmin).not.toBeNull();

    await ctx.ownerPool.query(
      `DELETE FROM user_roles WHERE user_id = $1 AND role = 'IMS_ADMIN'`,
      [org.adminId],
    );

    const reqService = new RequestsService(
      ctx.appDb.db,
      new RequestsRepository(),
      new ApproverMappingsRepository(),
      new NotificationsRepository(),
    );

    await expect(
      reqService.approve(staleAdmin!, requestId, { version: 3, remarks: 'Stale' }, {}),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('requires remarks on reject and allows revise and resubmit restarting at HOD', async () => {
    const { agent: user, docId, revId, requestId } = await uploadAndSubmit(
      'user@test.local',
      'Reject Cycle Doc',
    );
    const hod = await signInAs(ctx.app, 'hod@test.local');

    const noRemarks = await hod
      .post(`/api/v1/requests/${requestId}/reject`)
      .send({ version: 1, remarks: '   ' });
    expect(noRemarks.status).toBe(422);
    expect(noRemarks.body.error.code).toBe('REMARKS_REQUIRED');

    const rejected = await hod
      .post(`/api/v1/requests/${requestId}/reject`)
      .send({ version: 1, remarks: 'Please fix title' });
    expect(rejected.status).toBe(200);
    expect(rejected.body.status).toBe('REJECTED');
    expect(rejected.body.revision.status).toBe('REJECTED');

    // Revise and resubmit -> starts again at PENDING_HOD
    const afterReject = await user.get(`/api/v1/documents/${docId}`);
    const revAfterReject = afterReject.body.revisions.find((r: { id: number }) => r.id === revId);
    expect(revAfterReject.status).toBe('REJECTED');

    const edit = await user
      .patch(`/api/v1/documents/${docId}/revisions/${revId}`)
      .send({ title: 'Fixed Title', version: revAfterReject.version });
    expect(edit.status).toBe(200);

    const resub = await user
      .post(`/api/v1/documents/${docId}/submit`)
      .set('Idempotency-Key', newIdempotencyKey())
      .send({ revisionId: revId, version: edit.body.version });
    expect(resub.status).toBe(201);
    expect(resub.body.requestId).not.toBe(requestId);
    expect(resub.body.status).toBe('PENDING_HOD');
  });
});

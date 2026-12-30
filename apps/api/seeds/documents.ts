import crypto from 'node:crypto';
import type { Transaction } from 'kysely';
import { sql } from 'kysely';
import type { Database } from '../src/db/types.js';
import type { StorageService } from '../src/storage/StorageService.js';
import { todayInIST, toNum } from '../src/lib/pagination.js';
import { buildBaseCode, buildDocumentCode } from '../src/modules/documents/documents.code.js';
import type { SeededMaster } from './master.js';
import type { SeededUsers } from './users.js';

function createSamplePdfBuffer(title: string): Buffer {
  const safe = title.replace(/[^\x20-\x7e]/g, '').replaceAll('(', '').replaceAll(')', '');
  const stream = `BT /F1 14 Tf 50 720 Td (${safe} - DEMO DATA) Tj ET`;
  const pdf = [
    '%PDF-1.7',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
    'xref',
    '0 6',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    '0000000241 00000 n ',
    '0000000309 00000 n ',
    'trailer << /Size 6 /Root 1 0 R >>',
    'startxref',
    '410',
    '%%EOF',
  ].join('\n');
  return Buffer.from(pdf, 'utf8');
}

interface SampleDocSpec {
  divisionCode: string;
  departmentCode: string;
  sectionKey: string;
  sectionCode: string;
  standardCode: string;
  categoryCode: string;
  docNo: number;
  title: string;
  originalName: string;
  scenario: 'PUBLISHED' | 'DRAFT' | 'UNDER_REVIEW' | 'REJECTED' | 'DELETED';
}

const SAMPLES: SampleDocSpec[] = [
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'IMS',
    categoryCode: 'IMR',
    docNo: 1,
    title: 'IMS APEX MANUAL (DEMO)',
    originalName: 'ims-apex-manual-demo.pdf',
    scenario: 'PUBLISHED',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'EMS',
    categoryCode: 'OBJ',
    docNo: 1,
    title: 'ENVIRONMENTAL OBJECTIVES AND POLICY (DEMO)',
    originalName: 'env-objectives-demo.pdf',
    scenario: 'PUBLISHED',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'EMS',
    categoryCode: 'EMP',
    docNo: 1,
    title: 'DUST SUPPRESSION MANAGEMENT PROGRAM (DEMO)',
    originalName: 'dust-suppression-emp-demo.pdf',
    scenario: 'PUBLISHED',
  },
  {
    divisionCode: 'B9',
    departmentCode: '06',
    sectionKey: 'B9/06/01',
    sectionCode: '01',
    standardCode: 'IMS',
    categoryCode: 'OCP',
    docNo: 1,
    title: 'KILN STARTUP OPERATIONAL CONTROL (DEMO)',
    originalName: 'kiln-startup-ocp-demo.pdf',
    scenario: 'PUBLISHED',
  },
  {
    divisionCode: 'CC1',
    departmentCode: '04',
    sectionKey: 'CC1/04/01',
    sectionCode: '01',
    standardCode: 'EMS',
    categoryCode: 'FOR',
    docNo: 1,
    title: 'SWITCHGEAR INSPECTION RECORD (DEMO)',
    originalName: 'switchgear-record-demo.pdf',
    scenario: 'PUBLISHED',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'EMS',
    categoryCode: 'FOR',
    docNo: 1,
    title: 'RECORD OF FIRE EXTINGUISHER (DEMO DRAFT)',
    originalName: 'fire-extinguisher-draft-demo.pdf',
    scenario: 'DRAFT',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'EMS',
    categoryCode: 'EAP',
    docNo: 1,
    title: 'MINES EMERGENCY RESPONSE PLAN (DEMO PENDING)',
    originalName: 'mines-eap-pending-demo.pdf',
    scenario: 'UNDER_REVIEW',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'IMS',
    categoryCode: 'ROP',
    docNo: 1,
    title: 'HAUL ROAD WATERING CHECKLIST (DEMO REJECTED)',
    originalName: 'haul-road-checklist-demo.pdf',
    scenario: 'REJECTED',
  },
  {
    divisionCode: 'S1',
    departmentCode: '02',
    sectionKey: 'S1/02/03',
    sectionCode: '03',
    standardCode: 'EMS',
    categoryCode: 'IEF',
    docNo: 1,
    title: 'OBSOLETE PUMP LOG SHEET (DEMO DELETED)',
    originalName: 'obsolete-pump-log-demo.pdf',
    scenario: 'DELETED',
  },
];

async function storeFile(
  tx: Transaction<Database>,
  storage: StorageService,
  originalName: string,
  title: string,
  uploadedBy: number,
  savedKeys: string[],
): Promise<string> {
  const content = createSamplePdfBuffer(title);
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  const now = new Date();
  const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.pdf`;

  await storage.save({ key, content });
  savedKeys.push(key);

  const row = await tx
    .insertInto('files')
    .values({
      storage_key: key,
      original_name: originalName,
      mime_type: 'application/pdf',
      size_bytes: content.length,
      sha256,
      uploaded_by: uploadedBy,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return row.id;
}

export async function seedDocuments(
  tx: Transaction<Database>,
  storage: StorageService,
  master: SeededMaster,
  users: SeededUsers,
): Promise<string[]> {
  const savedKeys: string[] = [];
  const today = todayInIST();

  for (const spec of SAMPLES) {
    const baseCode = buildBaseCode({
      divisionCode: spec.divisionCode,
      standardCode: spec.standardCode,
      departmentCode: spec.departmentCode,
      sectionCode: spec.sectionCode,
      categoryCode: spec.categoryCode,
      docNo: spec.docNo,
    });

    const existing = await tx
      .selectFrom('documents')
      .select('id')
      .where('base_code', '=', baseCode)
      .executeTakeFirst();
    if (existing) {
      continue;
    }

    const divisionId = master.divisionIds[spec.divisionCode] as number;
    const departmentId = master.departmentIds[spec.departmentCode] as number;
    const sectionId = master.sectionIds[spec.sectionKey] as number;
    const standardId = master.standardIds[spec.standardCode] as number;
    const categoryId = master.categoryIds[spec.categoryCode] as number;

    await tx
      .insertInto('document_counters')
      .values({
        section_id: sectionId,
        standard_id: standardId,
        category_id: categoryId,
        last_no: spec.docNo,
      })
      .onConflict((oc) =>
        oc.columns(['section_id', 'standard_id', 'category_id']).doUpdateSet({
          last_no: sql<number>`GREATEST(document_counters.last_no, ${spec.docNo})`,
        }),
      )
      .execute();

    const docCode = buildDocumentCode(baseCode, 1, 1);
    const fileId = await storeFile(tx, storage, spec.originalName, spec.title, users.userId, savedKeys);

    const docRow = await tx
      .insertInto('documents')
      .values({
        base_code: baseCode,
        division_id: divisionId,
        department_id: departmentId,
        section_id: sectionId,
        standard_id: standardId,
        category_id: categoryId,
        doc_no: spec.docNo,
        state: 'UNPUBLISHED',
        current_revision_id: null,
        created_by: users.userId,
        deleted_at: null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const docId = toNum(docRow.id);

    const revStatus =
      spec.scenario === 'PUBLISHED' || spec.scenario === 'DELETED'
        ? 'APPROVED'
        : spec.scenario === 'UNDER_REVIEW'
          ? 'IN_REVIEW'
          : spec.scenario === 'REJECTED'
            ? 'REJECTED'
            : 'DRAFT';

    const revRow = await tx
      .insertInto('document_revisions')
      .values({
        document_id: docId,
        issue_no: 1,
        revision_no: 1,
        document_code: docCode,
        title: spec.title,
        file_id: fileId,
        change_summary: null,
        status: revStatus,
        effective_date: revStatus === 'APPROVED' ? today : null,
        created_by: users.userId,
        version: revStatus === 'DRAFT' ? 1 : 2,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const revId = toNum(revRow.id);

    if (spec.scenario === 'PUBLISHED' || spec.scenario === 'DELETED') {
      await tx
        .updateTable('documents')
        .set({
          state: spec.scenario === 'DELETED' ? 'DELETED' : 'PUBLISHED',
          current_revision_id: revId,
          deleted_at: spec.scenario === 'DELETED' ? new Date() : null,
        })
        .where('id', '=', String(docId))
        .execute();

      const reqRow = await tx
        .insertInto('approval_requests')
        .values({
          type: 'NEW',
          document_id: docId,
          revision_id: revId,
          file_id: fileId,
          status: 'APPROVED',
          reason: null,
          requested_by: users.userId,
          closed_at: new Date(),
          version: 4,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const reqId = toNum(reqRow.id);

      await tx
        .insertInto('approval_actions')
        .values([
          {
            request_id: reqId,
            level: 'HOD',
            decision: 'APPROVE',
            actor_id: users.hodId,
            remarks: 'Demo approval',
          },
          {
            request_id: reqId,
            level: 'MR',
            decision: 'APPROVE',
            actor_id: users.mrId,
            remarks: 'Demo approval',
          },
          {
            request_id: reqId,
            level: 'IMS_ADMIN',
            decision: 'APPROVE',
            actor_id: users.adminId,
            remarks: 'Demo publish',
          },
        ])
        .execute();

      if (spec.scenario === 'DELETED') {
        const delReq = await tx
          .insertInto('approval_requests')
          .values({
            type: 'DELETION',
            document_id: docId,
            revision_id: revId,
            file_id: fileId,
            status: 'APPROVED',
            reason: 'Superseded by consolidated plant log (demo).',
            requested_by: users.userId,
            closed_at: new Date(),
            version: 4,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const delReqId = toNum(delReq.id);

        await tx
          .insertInto('approval_actions')
          .values([
            {
              request_id: delReqId,
              level: 'HOD',
              decision: 'APPROVE',
              actor_id: users.hodId,
              remarks: 'Confirmed obsolete',
            },
            {
              request_id: delReqId,
              level: 'MR',
              decision: 'APPROVE',
              actor_id: users.mrId,
              remarks: 'Approved removal',
            },
            {
              request_id: delReqId,
              level: 'IMS_ADMIN',
              decision: 'APPROVE',
              actor_id: users.adminId,
              remarks: 'Removed from active library',
            },
          ])
          .execute();
      }
    } else if (spec.scenario === 'UNDER_REVIEW') {
      const reqRow = await tx
        .insertInto('approval_requests')
        .values({
          type: 'NEW',
          document_id: docId,
          revision_id: revId,
          file_id: fileId,
          status: 'PENDING_HOD',
          reason: null,
          requested_by: users.userId,
          closed_at: null,
          version: 1,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      await tx
        .insertInto('notifications')
        .values({
          user_id: users.hodId,
          request_id: toNum(reqRow.id),
          type: 'APPROVAL_PENDING',
          message: `NEW request for ${docCode} (${spec.title}) is awaiting HOD approval.`,
          read_at: null,
        })
        .execute();
    } else if (spec.scenario === 'REJECTED') {
      const reqRow = await tx
        .insertInto('approval_requests')
        .values({
          type: 'NEW',
          document_id: docId,
          revision_id: revId,
          file_id: fileId,
          status: 'REJECTED',
          reason: null,
          requested_by: users.userId,
          closed_at: new Date(),
          version: 2,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const reqId = toNum(reqRow.id);

      await tx
        .insertInto('approval_actions')
        .values({
          request_id: reqId,
          level: 'HOD',
          decision: 'REJECT',
          actor_id: users.hodId,
          remarks: 'Attach the current issue of the checklist (demo rejection).',
        })
        .execute();

      await tx
        .insertInto('notifications')
        .values({
          user_id: users.userId,
          request_id: reqId,
          type: 'REQUEST_REJECTED',
          message: `Your new request for ${docCode} (${spec.title}) was rejected by HOD.`,
          read_at: null,
        })
        .execute();
    }
  }

  return savedKeys;
}

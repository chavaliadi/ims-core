import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import ExcelJS from 'exceljs';
import supertest from 'supertest';
import pg from 'pg';
import type { Express } from 'express';
import type { Role } from '@ims/shared';
import { parseEnv } from '../src/config/env.js';
import { createDatabase, type DatabaseHandle } from '../src/db/client.js';
import { createLogger } from '../src/lib/logger.js';
import { LocalStorage } from '../src/storage/LocalStorage.js';
import { createApp } from '../src/app.js';

const apiDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
dotenv.config({ path: path.join(apiDir, '.env') });

export interface TestContext {
  app: Express;
  appDb: DatabaseHandle;
  ownerPool: pg.Pool;
  storageDir: string;
  storage: LocalStorage;
  cleanup: () => Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const testDbUrl = process.env.TEST_DATABASE_URL;
  const testOwnerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!testDbUrl || !testOwnerUrl) {
    throw new Error('TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL must be set.');
  }

  const storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ims-core-test-'));
  const env = parseEnv({
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: testDbUrl,
    AUTH_DEV_LOGIN: 'true',
    WEB_ORIGIN: 'http://localhost:5173',
    STORAGE_LOCAL_DIR: storageDir,
    SESSION_SECRET: 'test-session-secret-at-least-32-characters-long',
    LOG_LEVEL: 'silent',
  });

  const appDb = createDatabase(testDbUrl);
  const ownerPool = new pg.Pool({ connectionString: testOwnerUrl });
  const storage = new LocalStorage(storageDir);
  const logger = createLogger(env);

  const app = createApp({
    env,
    db: appDb.db,
    pool: appDb.pool,
    storage,
    logger,
  });

  return {
    app,
    appDb,
    ownerPool,
    storageDir,
    storage,
    cleanup: async () => {
      await appDb.close();
      await ownerPool.end();
      await fs.rm(storageDir, { recursive: true, force: true });
    },
  };
}

export async function truncateAllTables(ownerPool: pg.Pool): Promise<void> {
  await ownerPool.query(`
    TRUNCATE TABLE
      idempotency_keys,
      audit_logs,
      notifications,
      approval_actions,
      approval_requests,
      document_counters,
      document_revisions,
      documents,
      files,
      approver_mappings,
      user_assignments,
      categories,
      iso_clause_sub_sections,
      iso_clause_sections,
      iso_clauses,
      standards,
      sections,
      departments,
      divisions,
      user_roles,
      users,
      session
    RESTART IDENTITY CASCADE;
  `);
}

export interface BasicOrgFixture {
  divisionId: number;
  otherDivisionId: number;
  departmentId: number;
  otherDepartmentId: number;
  sectionId: number;
  otherSectionId: number;
  standardId: number;
  categoryId: number;
  userId: number;
  otherUserId: number;
  hodId: number;
  secondHodId: number;
  otherHodId: number;
  mrId: number;
  otherMrId: number;
  adminId: number;
}

export async function seedBasicOrg(ownerPool: pg.Pool): Promise<BasicOrgFixture> {
  const divRes = await ownerPool.query<{ id: string }>(
    `INSERT INTO divisions (code, name, latitude, longitude) VALUES ('S1', 'Unit-I/II', 26.1, 74.1), ('B9', 'Unit-IX/X', 26.2, 74.2) RETURNING id`,
  );
  const deptRes = await ownerPool.query<{ id: string }>(
    `INSERT INTO departments (code, name) VALUES ('02', 'Mines'), ('06', 'Process') RETURNING id`,
  );
  const divisionId = Number(divRes.rows[0]?.id);
  const otherDivisionId = Number(divRes.rows[1]?.id);
  const departmentId = Number(deptRes.rows[0]?.id);
  const otherDepartmentId = Number(deptRes.rows[1]?.id);

  const secRes = await ownerPool.query<{ id: string }>(
    `INSERT INTO sections (division_id, department_id, code, name)
     VALUES ($1, $2, '03', 'Phase-II'), ($3, $4, '01', 'Kiln-1')
     RETURNING id`,
    [divisionId, departmentId, otherDivisionId, otherDepartmentId],
  );
  const sectionId = Number(secRes.rows[0]?.id);
  const otherSectionId = Number(secRes.rows[1]?.id);

  const stdRes = await ownerPool.query<{ id: string }>(
    `INSERT INTO standards (code, name) VALUES ('EMS', 'Environment') RETURNING id`,
  );
  const catRes = await ownerPool.query<{ id: string }>(
    `INSERT INTO categories (code, name, pyramid_level) VALUES ('FOR', 'Format', 5) RETURNING id`,
  );

  async function makeUser(
    email: string,
    fullName: string,
    roles: Role[],
    assignedSectionIds: number[],
  ): Promise<number> {
    const res = await ownerPool.query<{ id: string }>(
      `INSERT INTO users (email, full_name, is_active) VALUES ($1, $2, true) RETURNING id`,
      [email, fullName],
    );
    const id = Number(res.rows[0]?.id);
    for (const role of roles) {
      await ownerPool.query(`INSERT INTO user_roles (user_id, role) VALUES ($1, $2)`, [id, role]);
    }
    for (const sid of assignedSectionIds) {
      await ownerPool.query(`INSERT INTO user_assignments (user_id, section_id) VALUES ($1, $2)`, [
        id,
        sid,
      ]);
    }
    return id;
  }

  const userId = await makeUser('user@test.local', 'Test User', ['USER'], [sectionId]);
  const otherUserId = await makeUser('other@test.local', 'Other User', ['USER'], [otherSectionId]);
  const hodId = await makeUser('hod@test.local', 'Test HOD', ['HOD'], [sectionId]);
  const secondHodId = await makeUser('hod2@test.local', 'Second HOD', ['HOD'], [sectionId]);
  const otherHodId = await makeUser('otherhod@test.local', 'Other HOD', ['HOD'], [otherSectionId]);
  const mrId = await makeUser('mr@test.local', 'Test MR', ['MR'], [sectionId]);
  const otherMrId = await makeUser('othermr@test.local', 'Other MR', ['MR'], [otherSectionId]);
  const adminId = await makeUser('admin@test.local', 'Test Admin', ['IMS_ADMIN'], [sectionId]);

  await ownerPool.query(
    `INSERT INTO approver_mappings (level, user_id, division_id, department_id, is_active) VALUES
      ('HOD', $1, $4, $5, true),
      ('HOD', $2, $4, $5, true),
      ('HOD', $3, $6, $7, true),
      ('MR', $8, $4, NULL, true),
      ('MR', $9, $6, NULL, true)`,
    [hodId, secondHodId, otherHodId, divisionId, departmentId, otherDivisionId, otherDepartmentId, mrId, otherMrId],
  );

  return {
    divisionId,
    otherDivisionId,
    departmentId,
    otherDepartmentId,
    sectionId,
    otherSectionId,
    standardId: Number(stdRes.rows[0]?.id),
    categoryId: Number(catRes.rows[0]?.id),
    userId,
    otherUserId,
    hodId,
    secondHodId,
    otherHodId,
    mrId,
    otherMrId,
    adminId,
  };
}

export async function signInAs(app: Express, email: string) {
  const agent = supertest.agent(app);
  const res = await agent.post('/api/v1/auth/dev-login').send({ email });
  if (res.status !== 200) {
    throw new Error(`Failed to sign in as ${email}: status=${res.status} body=${JSON.stringify(res.body)}`);
  }
  return agent;
}

export function buildPdfBuffer(label = 'IMS TEST'): Buffer {
  const safe = label.replace(/[^\x20-\x7e]/g, '').replaceAll('(', '').replaceAll(')', '');
  const stream = `BT /F1 12 Tf 40 720 Td (${safe}) Tj ET`;
  return Buffer.from(
    [
      '%PDF-1.7',
      '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
      '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
      '3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj',
      '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
      `5 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
      '%%EOF',
    ].join('\n'),
    'utf8',
  );
}

export async function buildXlsxBuffer(label = 'IMS TEST'): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  ws.addRow(['Title']);
  ws.addRow([label]);
  const data = await wb.xlsx.writeBuffer();
  return Buffer.from(data);
}

export function buildElfBuffer(): Buffer {
  return Buffer.from([
    0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x02, 0x00, 0x3e, 0x00, 0x01, 0x00, 0x00, 0x00,
  ]);
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

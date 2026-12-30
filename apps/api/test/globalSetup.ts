import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { runner } from 'node-pg-migrate';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(__dirname, '..');

export default async function globalSetup(): Promise<void> {
  dotenv.config({ path: path.join(apiDir, '.env') });

  const migrationUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!migrationUrl) {
    throw new Error('TEST_MIGRATION_DATABASE_URL must be set in apps/api/.env to run tests.');
  }

  await runner({
    databaseUrl: migrationUrl,
    dir: path.join(apiDir, 'migrations'),
    direction: 'up',
    migrationsTable: 'pgmigrations',
    singleTransaction: true,
    log: () => undefined,
  });
}

import pg from 'pg';
import { Kysely, PostgresDialect, type Transaction } from 'kysely';
import type { Database } from './types.js';

export type DbClient = Kysely<Database> | Transaction<Database>;

export interface DatabaseHandle {
  pool: pg.Pool;
  db: Kysely<Database>;
  close: () => Promise<void>;
}

// Keep PostgreSQL DATE columns as 'YYYY-MM-DD' strings rather than UTC midnight Date objects.
const PG_DATE_OID = 1082;
pg.types.setTypeParser(PG_DATE_OID, (val) => val);

export function createDatabase(connectionString: string): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const db = new Kysely<Database>({
    dialect: new PostgresDialect({ pool }),
  });

  return {
    pool,
    db,
    close: async () => {
      await db.destroy();
    },
  };
}

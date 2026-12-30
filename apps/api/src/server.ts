import { loadEnv } from './config/env.js';
import { createDatabase } from './db/client.js';
import { LocalStorage } from './storage/LocalStorage.js';
import { createLogger } from './lib/logger.js';
import { createApp } from './app.js';

const env = loadEnv();
const logger = createLogger(env);
const dbHandle = createDatabase(env.DATABASE_URL);
const storage = new LocalStorage(env.STORAGE_LOCAL_DIR);

const app = createApp({
  env,
  db: dbHandle.db,
  pool: dbHandle.pool,
  storage,
  logger,
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, nodeEnv: env.NODE_ENV }, 'IMS Core API listening');
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down IMS Core API');

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  await dbHandle.close();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

import { loadEnv } from '../src/config/env.js';
import { createDatabase } from '../src/db/client.js';
import { createLogger } from '../src/lib/logger.js';
import { LocalStorage } from '../src/storage/LocalStorage.js';
import { seedMasterData } from './master.js';
import { seedUsers } from './users.js';
import { seedDocuments } from './documents.js';

const env = loadEnv();
const logger = createLogger(env);

if (env.NODE_ENV === 'production') {
  throw new Error('Refusing to run demo seeds when NODE_ENV=production.');
}

const dbHandle = createDatabase(env.DATABASE_URL);
const storage = new LocalStorage(env.STORAGE_LOCAL_DIR);
let savedKeys: string[] = [];

try {
  savedKeys = await dbHandle.db.transaction().execute(async (tx) => {
    const master = await seedMasterData(tx);
    const users = await seedUsers(tx, master);
    return seedDocuments(tx, storage, master, users);
  });
  logger.info({ sampleFilesCreated: savedKeys.length }, 'Demo seed completed');
} catch (error) {
  for (const key of savedKeys) {
    await storage.remove(key);
  }
  logger.error({ err: error }, 'Demo seed failed');
  process.exitCode = 1;
} finally {
  await dbHandle.close();
}

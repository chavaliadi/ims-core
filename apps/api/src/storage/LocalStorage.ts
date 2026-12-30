import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { SaveFileInput, StorageService } from './StorageService.js';

const SAFE_KEY_PATTERN =
  /^[0-9]{4}\/[0-9]{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|xlsx)$/;

export class LocalStorage implements StorageService {
  private readonly rootDir: string;

  constructor(baseDir: string) {
    this.rootDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    if (!SAFE_KEY_PATTERN.test(key)) {
      throw new Error('Invalid storage key format');
    }
    const resolved = path.resolve(this.rootDir, key);
    const relative = path.relative(this.rootDir, resolved);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.length === 0) {
      throw new Error('Resolved storage path escapes storage root');
    }
    return resolved;
  }

  private async ensureContainedPath(target: string): Promise<void> {
    await fsp.mkdir(this.rootDir, { recursive: true });
    const realRoot = await fsp.realpath(this.rootDir);
    const parentDir = path.dirname(target);
    await fsp.mkdir(parentDir, { recursive: true });
    const realParent = await fsp.realpath(parentDir);
    const relative = path.relative(realRoot, realParent);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('Storage parent directory escapes storage root');
    }
  }

  async save(input: SaveFileInput): Promise<void> {
    const target = this.resolveSafePath(input.key);
    await this.ensureContainedPath(target);
    const tempPath = `${target}.tmp`;
    await fsp.writeFile(tempPath, input.content, { flag: 'wx', mode: 0o600 });
    await fsp.rename(tempPath, target);
  }

  async read(key: string): Promise<Readable> {
    const target = this.resolveSafePath(key);
    const realRoot = await fsp.realpath(this.rootDir);
    const realTarget = await fsp.realpath(target);
    const relative = path.relative(realRoot, realTarget);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.length === 0) {
      throw new Error('Storage read path escapes storage root');
    }
    return fs.createReadStream(realTarget);
  }

  async remove(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    try {
      const realRoot = await fsp.realpath(this.rootDir);
      const realTarget = await fsp.realpath(target);
      const relative = path.relative(realRoot, realTarget);
      if (relative.startsWith('..') || path.isAbsolute(relative) || relative.length === 0) {
        throw new Error('Storage delete path escapes storage root');
      }
      await fsp.unlink(realTarget);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      throw error;
    }
  }
}

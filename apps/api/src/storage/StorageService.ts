import type { Readable } from 'node:stream';

export interface SaveFileInput {
  key: string;
  content: Buffer;
}

export interface StorageService {
  save(input: SaveFileInput): Promise<void>;
  read(key: string): Promise<Readable>;
  remove(key: string): Promise<void>;
}

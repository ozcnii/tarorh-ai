/** LocalFS-драйвер: диск сервера, раздача через nginx (для машин без S3). */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { assertValidKey, type FileStorage } from './types.js';

export class LocalFsStorage implements FileStorage {
  constructor(
    private readonly baseDir: string,
    /** базовый публичный URL (nginx); без него getUrl недоступен */
    private readonly publicBaseUrl?: string,
  ) {}

  private resolve(key: string): string {
    assertValidKey(key);
    const full = path.resolve(this.baseDir, key);
    // двойная защита от выхода за baseDir (помимо assertValidKey)
    if (!full.startsWith(path.resolve(this.baseDir) + path.sep)) {
      throw new Error(`ключ выходит за пределы хранилища: ${key}`);
    }
    return full;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  }

  async getUrl(key: string): Promise<string> {
    assertValidKey(key);
    if (!this.publicBaseUrl) {
      throw new Error('STORAGE_PUBLIC_URL не задан — getUrl для LocalFS недоступен');
    }
    return `${this.publicBaseUrl.replace(/\/$/, '')}/${key}`;
  }

  async delete(prefix: string): Promise<void> {
    const full = this.resolve(prefix);
    await rm(full, { recursive: true, force: true });
  }
}

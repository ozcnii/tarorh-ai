/** Абстракция файлового хранилища (system-design §9, decisions §11.0). */

export interface FileStorage {
  put(key: string, data: Buffer, contentType?: string): Promise<void>;
  /** публичный URL (nginx для LocalFS, presigned для S3) */
  getUrl(key: string): Promise<string>;
  /** удаление по префиксу — для каскада 152-ФЗ (`cards/{userId}/`) */
  delete(prefix: string): Promise<void>;
}

export class StorageKeyError extends Error {
  constructor(key: string) {
    super(`Недопустимый ключ хранилища: ${key}`);
    this.name = 'StorageKeyError';
  }
}

const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

/** Ключи — только безопасный алфавит, без ведущего слэша и path traversal. */
export function assertValidKey(key: string): void {
  if (!KEY_RE.test(key) || key.includes('..') || key.includes('//')) {
    throw new StorageKeyError(key);
  }
}

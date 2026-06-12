// @taroth/storage — абстракция файлового хранилища (LocalFS / любой S3).
export { StorageKeyError, assertValidKey } from './types.js';
export type { FileStorage } from './types.js';
export { LocalFsStorage } from './local-fs.js';
export { S3Storage } from './s3.js';
export type { S3Config } from './s3.js';

export const PACKAGE_NAME = '@taroth/storage' as const;

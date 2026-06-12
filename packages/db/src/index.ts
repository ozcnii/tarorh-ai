// @taroth/db — Prisma-клиент, чистые хелперы подписки, seed.
export { PrismaClient, createPrismaClient } from './client.js';
export * from './client.js';
export {
  hasEverHadPaidPeriod,
  isReadOnly,
  nextPeriodStart,
  pickActivePeriod,
} from './subscription.js';
export type { PeriodLike } from './subscription.js';
export { DEFAULT_SETTINGS, seed } from './seed.js';

export const PACKAGE_NAME = '@taroth/db' as const;
export { ContentValidationError, importContentDir, validateContentFile } from './import-content.js';
export type { ContentFile } from './import-content.js';

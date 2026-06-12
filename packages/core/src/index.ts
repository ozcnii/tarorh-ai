// @taroth/core — доменные сервисы.
// Конвенция (решение владельца, 12.06.2026): сервисы и адаптеры — классы
// с конструкторной инъекцией; чистая математика и предикаты — функции.
export type { Clock, KeyValueStore, NewUserInput, Sleeper, UserRecord, UserStore } from './ports.js';
export { ProfileService, hasAcceptedTos, parseRefPayload, referralCodeFor } from './profile.js';
export type { EnsureUserResult } from './profile.js';
export { CalcService, EPHEMERAL_TTL_SECONDS, ephemeralCalcKey } from './calc.js';
export { LimitsService } from './limits.js';
export { TELEGRAM_GLOBAL_RATE, TelegramThrottler } from './throttle.js';
export type { Throttler } from './throttle.js';
export { CONTENT_POSITIONS, ContentService, MissingContentError } from './content.js';
export type { ContentPosition, ContentStore } from './content.js';
export { PrismaContentStore } from './adapters/prisma-content-store.js';
export { PrismaUserStore } from './adapters/prisma-user-store.js';
export { RedisKv } from './adapters/redis-kv.js';

export const PACKAGE_NAME = '@taroth/core' as const;

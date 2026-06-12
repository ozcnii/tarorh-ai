// @taroth/core — доменные сервисы (DDD-light: чистые функции + DI).
export type { Clock, KeyValueStore, NewUserInput, Sleeper, UserRecord, UserStore } from './ports.js';
export { acceptTos, ensureUser, hasAcceptedTos, parseRefPayload, referralCodeFor } from './profile.js';
export type { EnsureUserResult } from './profile.js';
export { EPHEMERAL_TTL_SECONDS, ephemeralCalcKey, performEphemeralCalc } from './calc.js';
export type { CalcDeps } from './calc.js';
export { allowRate, allowUserRequest } from './limits.js';
export type { RateLimitDeps } from './limits.js';
export { TELEGRAM_GLOBAL_RATE, createTelegramThrottler } from './throttle.js';
export type { Throttler, ThrottlerDeps } from './throttle.js';
export { createPrismaUserStore } from './adapters/prisma-user-store.js';
export { createRedisKv } from './adapters/redis-kv.js';

export const PACKAGE_NAME = '@taroth/core' as const;

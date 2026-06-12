/**
 * Лимиты и rate limiting (system-design §4.2 limits, §12):
 * скользящее окно фиксированной ширины на Redis-счётчиках.
 */
import type { Clock, KeyValueStore } from './ports.js';

export interface RateLimitDeps {
  kv: KeyValueStore;
  now: Clock;
}

/**
 * true — запрос разрешён. Счётчик на окно фиксированной ширины:
 * ключ включает индекс окна, TTL = ширина окна (само истекает).
 */
export async function allowRate(
  deps: RateLimitDeps,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const windowIndex = Math.floor(deps.now().getTime() / 1000 / windowSeconds);
  const count = await deps.kv.incr(`rate:${bucket}:${windowIndex}`, windowSeconds);
  return count <= limit;
}

/** Глобальный анти-флуд на пользователя: 30 запросов в минуту (system-design §12). */
export function allowUserRequest(deps: RateLimitDeps, userId: bigint): Promise<boolean> {
  return allowRate(deps, `user:${userId}`, 30, 60);
}

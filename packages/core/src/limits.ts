/**
 * Лимиты и rate limiting (system-design §4.2 limits, §12):
 * окно фиксированной ширины на Redis-счётчиках.
 */
import type { Clock, KeyValueStore } from './ports.js';

export class LimitsService {
  constructor(
    private readonly kv: KeyValueStore,
    private readonly clock: Clock,
  ) {}

  /**
   * true — запрос разрешён. Счётчик на окно фиксированной ширины:
   * ключ включает индекс окна, TTL = ширина окна (само истекает).
   */
  async allowRate(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
    const windowIndex = Math.floor(this.clock().getTime() / 1000 / windowSeconds);
    const count = await this.kv.incr(`rate:${bucket}:${windowIndex}`, windowSeconds);
    return count <= limit;
  }

  /** Глобальный анти-флуд на пользователя: 30 апдейтов в минуту (system-design §12). */
  allowUserRequest(userId: bigint): Promise<boolean> {
    return this.allowRate(`user:${userId}`, 30, 60);
  }
}

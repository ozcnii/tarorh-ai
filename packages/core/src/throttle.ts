/**
 * Единый троттлер исходящих в Telegram (system-design §12):
 * ≤ 25 сообщений/с суммарно для всех отправителей (app и worker делят
 * счётчик через Redis). Вызывается перед КАЖДЫМ исходящим Bot API вызовом.
 */
import type { Clock, KeyValueStore, Sleeper } from './ports.js';

export const TELEGRAM_GLOBAL_RATE = 25;

export interface ThrottlerDeps {
  kv: KeyValueStore;
  now: Clock;
  sleep: Sleeper;
}

export interface Throttler {
  /** Возвращается, когда отправку можно выполнять. Порядок вызовов сохраняется. */
  acquire(): Promise<void>;
}

export function createTelegramThrottler(
  deps: ThrottlerDeps,
  limitPerSecond: number = TELEGRAM_GLOBAL_RATE,
): Throttler {
  // последовательная очередь: параллельные acquire выстраиваются друг за другом
  let tail: Promise<void> = Promise.resolve();

  async function waitSlot(): Promise<void> {
    // максимум несколько секунд ожидания; цикл всегда завершается — окно сменяется
    for (;;) {
      const nowMs = deps.now().getTime();
      const second = Math.floor(nowMs / 1000);
      const count = await deps.kv.incr(`tg:throttle:${second}`, 2);
      if (count <= limitPerSecond) return;
      await deps.sleep(1000 - (nowMs % 1000));
    }
  }

  return {
    acquire(): Promise<void> {
      const turn = tail.then(waitSlot);
      // очередь не должна ломаться, если предыдущий acquire упал
      tail = turn.catch(() => undefined);
      return turn;
    },
  };
}

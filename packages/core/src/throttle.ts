/**
 * Единый троттлер исходящих в Telegram (system-design §12):
 * ≤ 25 сообщений/с суммарно для всех отправителей (app и worker делят
 * счётчик через Redis). Вызывается перед КАЖДЫМ исходящим Bot API вызовом.
 */
import type { Clock, KeyValueStore, Sleeper } from './ports.js';

export const TELEGRAM_GLOBAL_RATE = 25;

export interface Throttler {
  /** Возвращается, когда отправку можно выполнять. Порядок вызовов сохраняется. */
  acquire(): Promise<void>;
}

export class TelegramThrottler implements Throttler {
  /** последовательная очередь: параллельные acquire выстраиваются друг за другом */
  private tail: Promise<void> = Promise.resolve();

  constructor(
    private readonly kv: KeyValueStore,
    private readonly clock: Clock,
    private readonly sleep: Sleeper,
    private readonly limitPerSecond: number = TELEGRAM_GLOBAL_RATE,
  ) {}

  acquire(): Promise<void> {
    const turn = this.tail.then(() => this.waitSlot());
    // очередь не должна ломаться, если предыдущий acquire упал
    this.tail = turn.catch(() => undefined);
    return turn;
  }

  private async waitSlot(): Promise<void> {
    // цикл всегда завершается — секундное окно сменяется
    for (;;) {
      const nowMs = this.clock().getTime();
      const second = Math.floor(nowMs / 1000);
      const count = await this.kv.incr(`tg:throttle:${second}`, 2);
      if (count <= this.limitPerSecond) return;
      await this.sleep(1000 - (nowMs % 1000));
    }
  }
}

/**
 * Консьюмер q-render-png (system-design §4.4): расчёт → SVG → PNG →
 * storage → отправка фото с кнопками. Класс с DI — тестируется без BullMQ.
 */
import { calculatePersonal } from '@taroth/matrix';
import { renderMatrixCardPng } from '@taroth/render';
import type { FileStorage } from '@taroth/storage';
import type { RenderPngJobData } from '@taroth/shared';

export type CardButton = { text: string; url: string } | { text: string; callback_data: string };

export interface PhotoMessage {
  chatId: number;
  photo: Buffer;
  caption: string;
  replyMarkup: { inline_keyboard: CardButton[][] };
}

export interface RenderConsumerDeps {
  storage: FileStorage;
  /** отправка фото (за троттлером) */
  sendPhoto: (msg: PhotoMessage) => Promise<void>;
  /** уведомление о финальном провале (DLQ) */
  sendFailureNotice: (chatId: number) => Promise<void>;
  botName: string;
  clock: () => Date;
  log: (msg: string, fields?: Record<string, unknown>) => void;
}

/**
 * Финальный ли это провал (надо ли уведомлять пользователя):
 * исчерпаны попытки ИЛИ ошибка неустранимая (UnrecoverableError — без ретраев).
 */
export function isFinalFailure(
  attemptsMade: number,
  maxAttempts: number,
  errorName?: string,
): boolean {
  return errorName === 'UnrecoverableError' || attemptsMade >= maxAttempts;
}

export class RenderPngConsumer {
  constructor(private readonly deps: RenderConsumerDeps) {}

  storageKey(data: RenderPngJobData): string {
    const { day, month, year } = data.birthDate;
    return `cards/${data.userId}/${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}-${data.format}.png`;
  }

  async handle(data: RenderPngJobData): Promise<void> {
    const matrix = calculatePersonal(data.birthDate, this.deps.clock());
    const png = await renderMatrixCardPng(matrix, {
      name: data.name,
      botName: this.deps.botName,
      format: data.format,
    });
    await this.deps.storage.put(this.storageKey(data), png, 'image/png');

    const shareText = `Моя Матрица Судьбы ✨ Посчитай свою: t.me/${this.deps.botName}`;
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${this.deps.botName}`)}&text=${encodeURIComponent(shareText)}`;
    await this.deps.sendPhoto({
      chatId: data.chatId,
      photo: png,
      caption: 'Твоя карта готова — делись в Stories и отмечай нас ✨',
      replyMarkup: {
        inline_keyboard: [
          [{ text: 'Поделиться ✨', url: shareUrl }],
          [
            { text: 'Сохранить ❤️', callback_data: 'save:request' },
            { text: 'Расширить разбор 🔮', callback_data: 'expand:request' },
          ],
        ],
      },
    });
    this.deps.log('render:ok', { user_id: data.userId, format: data.format });
  }

  /** финальный провал после всех ретраев — пользователь не остаётся в тишине */
  async onFinalFailure(data: RenderPngJobData, error: string): Promise<void> {
    this.deps.log('render:failed_final', { user_id: data.userId, error });
    await this.deps.sendFailureNotice(data.chatId).catch(() => undefined);
  }
}

/**
 * Контракты очередей BullMQ (system-design §4.4): имена и типы payload.
 * bigint в JSON не сериализуется — идентификаторы передаются строками.
 */

export const QUEUE_RENDER_PNG = 'render-png';

export interface RenderPngJobData {
  /** куда отправить картинку */
  chatId: number;
  /** владелец расчёта (bigint строкой) */
  userId: string;
  /** имя персоны для подписи на карточке (может отсутствовать) */
  name?: string;
  birthDate: { day: number; month: number; year: number };
  format: 'square' | 'story';
}

/** Дефолтная политика очередей: 3 попытки с экспоненциальным backoff, провал — в DLQ. */
export const QUEUE_DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 500 },
  removeOnComplete: 100, // последние N успешных — для отладки
  removeOnFail: false, // провалившиеся остаются (DLQ)
} as const;

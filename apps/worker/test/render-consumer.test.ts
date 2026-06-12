/** Юнит консьюмера рендера: DI, без BullMQ и сети. */
import { describe, expect, it } from 'vitest';
import { RenderPngConsumer, isFinalFailure, type PhotoMessage } from '../src/render-consumer.js';
import type { FileStorage } from '@taroth/storage';
import type { RenderPngJobData } from '@taroth/shared';

function makeDeps() {
  const files = new Map<string, Buffer>();
  const storage: FileStorage = {
    async put(key, data) {
      files.set(key, data);
    },
    async getUrl(key) {
      return `mem://${key}`;
    },
    async delete() {},
  };
  const photos: PhotoMessage[] = [];
  const failures: number[] = [];
  const consumer = new RenderPngConsumer({
    storage,
    sendPhoto: async (m) => {
      photos.push(m);
    },
    sendFailureNotice: async (chatId) => {
      failures.push(chatId);
    },
    botName: 'tarothai_bot',
    clock: () => new Date('2026-06-12T00:00:00Z'),
    log: () => undefined,
  });
  return { consumer, files, photos, failures };
}

const JOB: RenderPngJobData = {
  chatId: 10,
  userId: '10',
  name: 'Катя',
  birthDate: { day: 21, month: 3, year: 1995 },
  format: 'square',
};

describe('RenderPngConsumer', () => {
  it('happy path: PNG в storage под ключом юзера + фото с кнопками', async () => {
    const { consumer, files, photos } = makeDeps();
    await consumer.handle(JOB);

    expect([...files.keys()]).toEqual(['cards/10/1995-03-21-square.png']);
    // размеры из IHDR-заголовка PNG (без зависимости от sharp в worker)
    const png = files.get('cards/10/1995-03-21-square.png')!;
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);

    expect(photos).toHaveLength(1);
    const kb = photos[0]!.replyMarkup.inline_keyboard;
    expect(kb[0]![0]!.text).toContain('Поделиться');
    expect('url' in kb[0]![0]! && kb[0]![0]!.url).toContain('t.me/share/url');
    expect(kb[1]!.map((b) => b.text).join()).toContain('Сохранить');
  }, 30_000);

  it('невалидная дата в payload → ошибка пробрасывается (для ретраев BullMQ)', async () => {
    const { consumer, photos } = makeDeps();
    await expect(
      consumer.handle({ ...JOB, birthDate: { day: 31, month: 2, year: 2000 } }),
    ).rejects.toThrowError();
    expect(photos).toHaveLength(0);
  });

  it('onFinalFailure шлёт уведомление и не падает, даже если отправка не удалась', async () => {
    const { consumer, failures } = makeDeps();
    await consumer.onFinalFailure(JOB, 'boom');
    expect(failures).toEqual([10]);

    const broken = new RenderPngConsumer({
      storage: { put: async () => {}, getUrl: async () => '', delete: async () => {} },
      sendPhoto: async () => {},
      sendFailureNotice: async () => {
        throw new Error('telegram down');
      },
      botName: 'b',
      clock: () => new Date(),
      log: () => undefined,
    });
    await expect(broken.onFinalFailure(JOB, 'boom')).resolves.toBeUndefined();
  });
});

describe('isFinalFailure (когда уведомлять пользователя)', () => {
  it.each([
    [1, 3, undefined, false], // первая из трёх — ещё ретраи
    [3, 3, undefined, true], // исчерпаны
    [1, 3, 'UnrecoverableError', true], // неустранимая — сразу финал
    [2, 3, 'Error', false],
  ])('attemptsMade=%s, max=%s, err=%s → %s', (made, max, name, expected) => {
    expect(isFinalFailure(made as number, max as number, name as string | undefined)).toBe(expected);
  });
});

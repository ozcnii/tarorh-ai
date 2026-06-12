/**
 * E2E бота без сети (grammY transformer перехватывает Bot API вызовы):
 * онбординг → ToS-гейт → расчёт → ошибки → rate limit.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Update, UserFromGetMe } from 'grammy/types';
import { createBot } from '../src/bot/create-bot.js';
import { CalcService, ContentService, LimitsService, ProfileService, TelegramThrottler, type ContentStore } from '@taroth/core';
// in-memory порты из core-тестов
import { memoryKv, memoryUsers } from '../../../packages/core/test/helpers.js';

const BOT_INFO: UserFromGetMe = {
  id: 1,
  is_bot: true,
  first_name: 'taroth',
  username: 'taroth_test_bot',
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
};

interface Sent {
  method: string;
  payload: Record<string, unknown>;
}

const FAKE_TEXT = 'т'.repeat(160); // ≥ 500 суммарно для 4 позиций

function makeHarness(startTime = new Date('2026-06-12T10:00:00Z'), contentStore?: ContentStore) {
  let t = startTime.getTime();
  const now = () => new Date(t);
  const advance = (ms: number) => {
    t += ms;
  };
  const kv = memoryKv(now);
  const users = memoryUsers();
  const sent: Sent[] = [];

  const enqueued: unknown[] = [];
  const bot = createBot({
    token: 'test:token',
    profile: new ProfileService(users, now),
    calc: new CalcService(kv, now),
    content: new ContentService(contentStore ?? { findText: async () => FAKE_TEXT }),
    limits: new LimitsService(kv, now),
    throttler: new TelegramThrottler(kv, now, async (ms) => advance(ms), 1000),
    enqueueRenderPng: async (data) => {
      enqueued.push(data);
    },
    log: () => undefined,
    botInfo: BOT_INFO,
  });

  // перехват всех исходящих Bot API вызовов
  bot.api.config.use(async (_prev, method, payload) => {
    sent.push({ method, payload: payload as Record<string, unknown> });
    const result =
      method === 'sendMessage'
        ? { message_id: sent.length, date: 0, chat: { id: 10, type: 'private' }, text: 'x' }
        : true;
    return { ok: true, result } as never;
  });

  let updateId = 0;
  const from = { id: 10, is_bot: false, first_name: 'Катя', language_code: 'ru' };
  const chat = { id: 10, type: 'private' as const };

  const text = (body: string, payloadEntities = false): Update => ({
    update_id: ++updateId,
    message: {
      message_id: updateId,
      date: 0,
      chat,
      from,
      text: body,
      ...(payloadEntities
        ? { entities: [{ type: 'bot_command' as const, offset: 0, length: 6 }] }
        : {}),
    },
  });

  const callback = (data: string): Update => ({
    update_id: ++updateId,
    callback_query: {
      id: String(updateId),
      from,
      chat_instance: 'ci',
      data,
      message: { message_id: 1, date: 0, chat, from: { ...BOT_INFO }, text: 'x' },
    },
  });

  const lastText = (): string => {
    const msgs = sent.filter((s) => s.method === 'sendMessage');
    return String(msgs.at(-1)?.payload['text'] ?? '');
  };

  const allTexts = (): string =>
    sent
      .filter((s) => s.method === 'sendMessage')
      .map((s) => String(s.payload['text'] ?? ''))
      .join('\n---\n');

  return { bot, users, sent, enqueued, text, callback, lastText, allTexts, advance };
}

describe('бот: онбординг и ToS-гейт', () => {
  let h: ReturnType<typeof makeHarness>;
  beforeEach(() => {
    h = makeHarness();
  });

  it('/start новому пользователю — приветствие с кнопкой «Принимаю»', async () => {
    await h.bot.handleUpdate(h.text('/start', true));
    expect(h.lastText()).toContain('развлекательный сервис');
    const kb = h.sent.at(-1)?.payload['reply_markup'] as {
      inline_keyboard: { text: string; callback_data: string }[][];
    };
    expect(kb.inline_keyboard[0]![0]!.callback_data).toBe('tos:accept');
  });

  it('дата до принятия ToS — снова просим принять (гейт)', async () => {
    await h.bot.handleUpdate(h.text('21.03.1995'));
    expect(h.lastText()).toContain('развлекательный сервис');
  });

  it('после «Принимаю» — просим дату; повторный /start идемпотентен', async () => {
    await h.bot.handleUpdate(h.text('/start', true));
    await h.bot.handleUpdate(h.callback('tos:accept'));
    expect(h.lastText()).toContain('дату рождения');
    await h.bot.handleUpdate(h.text('/start', true));
    expect(h.lastText()).toContain('С возвращением');
    expect(h.users.all()).toHaveLength(1);
  });

  it('реф-атрибуция из /start ref_42 сохраняется (бонусы — фича 19)', async () => {
    await h.users.create({ id: 42n, referralCode: 'r42' });
    await h.bot.handleUpdate(h.text('/start ref_42', true));
    const me = await h.users.findById(10n);
    expect(me?.referrerId).toBe(42n);
  });
});

describe('бот: расчёт', () => {
  let h: ReturnType<typeof makeHarness>;
  beforeEach(async () => {
    h = makeHarness();
    await h.bot.handleUpdate(h.text('/start', true));
    await h.bot.handleUpdate(h.callback('tos:accept'));
  });

  it('валидная дата → карточка с позициями (21.03.1995: Миссия 6, хвост 3–12–9)', async () => {
    await h.bot.handleUpdate(h.text('21.03.1995'));
    const out = h.allTexts();
    expect(out).toContain('Точка Миссии: аркан 6');
    expect(out).toContain('Кармический хвост: 3 – 12 – 9');
    // картинка поставлена в очередь рендера
    expect(h.enqueued).toHaveLength(1);
    expect(h.enqueued[0]).toMatchObject({ chatId: 10, format: 'square' });
  });

  it('после карточки приходит бесплатный сводный разбор (характер/миссия/любовь/деньги)', async () => {
    await h.bot.handleUpdate(h.text('21.03.1995'));
    const summaries = h.sent.filter(
      (s) => s.method === 'sendMessage' && String(s.payload['text']).includes('Твой характер'),
    );
    expect(summaries).toHaveLength(1);
    expect(String(summaries[0]!.payload['text']).length).toBeGreaterThanOrEqual(500);
  });

  it('длинные тексты (после редактуры) → разбор приходит несколькими сообщениями ≤ 4096', async () => {
    const long = makeHarness(new Date('2026-06-12T10:00:00Z'), { findText: async () => 'д'.repeat(2100) });
    await long.bot.handleUpdate(long.text('/start', true));
    await long.bot.handleUpdate(long.callback('tos:accept'));
    await long.bot.handleUpdate(long.text('21.03.1995'));
    const texts = long.sent
      .filter((s) => s.method === 'sendMessage')
      .map((s) => String(s.payload['text'] ?? ''));
    const summaryChunks = texts.filter((t) => t.includes('д'.repeat(100)));
    expect(summaryChunks.length).toBeGreaterThanOrEqual(2); // разбор порезан
    for (const t of texts) expect(t.length).toBeLessThanOrEqual(4096);
    expect(long.enqueued).toHaveLength(1); // и рендер не пострадал
  });

  it('контента нет → карточка и очередь работают, разбор тихо пропущен (негатив)', async () => {
    const h2 = makeHarness(new Date('2026-06-12T10:00:00Z'), { findText: async () => null });
    await h2.bot.handleUpdate(h2.text('/start', true));
    await h2.bot.handleUpdate(h2.callback('tos:accept'));
    await h2.bot.handleUpdate(h2.text('21.03.1995'));
    expect(h2.sent.map((s) => String(s.payload['text'] ?? '')).join()).toContain('Точка Миссии');
    expect(h2.enqueued).toHaveLength(1);
  });

  it('кнопки под карточкой: «Сохранить» и «Расширить» отвечают тизером (до фич 07/08)', async () => {
    await h.bot.handleUpdate(h.callback('save:request'));
    expect(h.lastText()).toContain('подписку');
    await h.bot.handleUpdate(h.callback('expand:request'));
    expect(h.lastText()).toContain('разбор');
  });

  it('словесный формат тоже работает', async () => {
    await h.bot.handleUpdate(h.text('21 марта 1995'));
    expect(h.allTexts()).toContain('Точка Миссии: аркан 6');
  });

  it('пересчёт без перезапуска: вторая дата считается сразу (PRD AC)', async () => {
    await h.bot.handleUpdate(h.text('21.03.1995'));
    await h.bot.handleUpdate(h.text('29.12.2001'));
    expect(h.allTexts()).toContain('Личность: аркан 11');
  });

  it('не-дата → дружелюбная подсказка форматов; рендер НЕ ставится в очередь', async () => {
    await h.bot.handleUpdate(h.text('кто я по знаку зодиака?'));
    expect(h.lastText()).toContain('не получилось разобрать дату');
    expect(h.enqueued).toHaveLength(0);
  });

  it('несуществующая дата → доменная ошибка дружелюбно (31.02.2000)', async () => {
    await h.bot.handleUpdate(h.text('31.02.2000'));
    expect(h.lastText()).toContain('Такой даты не бывает');
  });

  it('дата в будущем → отказ', async () => {
    await h.bot.handleUpdate(h.text('01.01.2030'));
    expect(h.lastText()).toContain('Такой даты не бывает');
  });
});

describe('бот: анти-флуд 30/мин (глобальный middleware — review фичи 03)', () => {
  it('31-й апдейт в минуту игнорируется, после паузы — снова работает', async () => {
    const h = makeHarness();
    // считается ЛЮБОЙ апдейт: /start (1) + callback (2) + 28 дат = 30
    await h.bot.handleUpdate(h.text('/start', true));
    await h.bot.handleUpdate(h.callback('tos:accept'));
    for (let i = 0; i < 28; i++) await h.bot.handleUpdate(h.text('21.03.1995'));

    const sentBefore = h.sent.length;
    await h.bot.handleUpdate(h.text('21.03.1995')); // 31-й апдейт за окно
    expect(h.sent.length).toBe(sentBefore); // молчим

    h.advance(61_000);
    const before = h.sent.length;
    await h.bot.handleUpdate(h.text('21.03.1995'));
    expect(h.sent.length).toBeGreaterThan(before); // снова отвечает
    expect(h.allTexts()).toContain('Точка Миссии');
  });

  it('флуд командой /start тоже ограничен (раньше обходил лимит)', async () => {
    const h = makeHarness();
    for (let i = 0; i < 30; i++) await h.bot.handleUpdate(h.text('/start', true));
    const sentBefore = h.sent.length;
    expect(sentBefore).toBe(30); // первые 30 получили ответ
    for (let i = 0; i < 70; i++) await h.bot.handleUpdate(h.text('/start', true));
    expect(h.sent.length).toBe(sentBefore); // дальше — тишина
  });
});

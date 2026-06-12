/**
 * Webhook-режим проверяется локально без Telegram: fastify.inject
 * имитирует HTTP-запросы Telegram к /telegram/webhook.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { UserFromGetMe } from 'grammy/types';
import { CalcService, ContentService, LimitsService, ProfileService, TelegramThrottler } from '@taroth/core';
import { createBot } from '../src/bot/create-bot.js';
import { WEBHOOK_PATH, createWebhookServer } from '../src/server.js';
import { memoryKv, memoryUsers } from '../../../packages/core/test/helpers.js';

const SECRET = 'test-secret-token';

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

let server: FastifyInstance;
const sent: { method: string; payload: Record<string, unknown> }[] = [];

beforeAll(async () => {
  const now = () => new Date('2026-06-12T10:00:00Z');
  const kv = memoryKv(now);
  const bot = createBot({
    token: 'test:token',
    profile: new ProfileService(memoryUsers(), now),
    calc: new CalcService(kv, now),
    content: new ContentService({ findText: async () => 'текст'.repeat(40) }),
    limits: new LimitsService(kv, now),
    throttler: new TelegramThrottler(kv, now, async () => undefined, 1000),
    enqueueRenderPng: async () => undefined,
    log: () => undefined,
    botInfo: BOT_INFO,
  });
  bot.api.config.use(async (_prev, method, payload) => {
    sent.push({ method, payload: payload as Record<string, unknown> });
    const result =
      method === 'sendMessage'
        ? { message_id: 1, date: 0, chat: { id: 10, type: 'private' }, text: 'x' }
        : true;
    return { ok: true, result } as never;
  });
  server = createWebhookServer(bot, SECRET);
  await server.ready();
});

afterAll(async () => {
  await server.close();
});

const update = {
  update_id: 1,
  message: {
    message_id: 1,
    date: 0,
    chat: { id: 10, type: 'private' },
    from: { id: 10, is_bot: false, first_name: 'Катя' },
    text: '/start',
    entities: [{ type: 'bot_command', offset: 0, length: 6 }],
  },
};

describe('webhook-сервер: secret_token (system-design §11.3)', () => {
  it('верный секрет → 200, апдейт обработан (бот ответил)', async () => {
    const before = sent.length;
    const res = await server.inject({
      method: 'POST',
      url: WEBHOOK_PATH,
      headers: { 'x-telegram-bot-api-secret-token': SECRET, 'content-type': 'application/json' },
      payload: update,
    });
    expect(res.statusCode).toBe(200);
    expect(sent.length).toBeGreaterThan(before); // welcome отправлен
  });

  it('неверный секрет → 401, апдейт НЕ обработан (фейковый successful_payment не пройдёт)', async () => {
    const before = sent.length;
    const res = await server.inject({
      method: 'POST',
      url: WEBHOOK_PATH,
      headers: { 'x-telegram-bot-api-secret-token': 'wrong', 'content-type': 'application/json' },
      payload: { ...update, update_id: 2 },
    });
    expect(res.statusCode).toBe(401);
    expect(sent.length).toBe(before);
  });

  it('без секрета → 401', async () => {
    const res = await server.inject({
      method: 'POST',
      url: WEBHOOK_PATH,
      headers: { 'content-type': 'application/json' },
      payload: { ...update, update_id: 3 },
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET на webhook-путь не существует', async () => {
    const res = await server.inject({ method: 'GET', url: WEBHOOK_PATH });
    expect(res.statusCode).toBe(404);
  });
});

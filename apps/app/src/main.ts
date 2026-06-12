/**
 * Точка входа app: polling (dev) / webhook (prod) — system-design §11.6.
 * Webhook защищён secret_token (§11.3).
 */
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import pino from 'pino';
import { QUEUE_DEFAULT_JOB_OPTIONS, QUEUE_RENDER_PNG, loadEnv } from '@taroth/shared';
import type { RenderPngJobData } from '@taroth/shared';
import { createPrismaClient } from '@taroth/db';
import {
  CalcService,
  ContentService,
  LimitsService,
  PrismaContentStore,
  PrismaUserStore,
  ProfileService,
  RedisKv,
  TelegramThrottler,
} from '@taroth/core';
import { createBot } from './bot/create-bot.js';
import { WEBHOOK_PATH, createWebhookServer } from './server.js';

const env = loadEnv();
const log = pino({ name: 'app' });

const prisma = createPrismaClient(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL);
const kv = new RedisKv(redis);
const clock = () => new Date();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// BullMQ требует отдельное соединение с maxRetriesPerRequest:null
const queueRedis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const renderQueue = new Queue<RenderPngJobData>(QUEUE_RENDER_PNG, {
  connection: queueRedis,
  defaultJobOptions: QUEUE_DEFAULT_JOB_OPTIONS,
});

const bot = createBot({
  token: env.BOT_TOKEN,
  profile: new ProfileService(new PrismaUserStore(prisma), clock),
  calc: new CalcService(kv, clock),
  content: new ContentService(new PrismaContentStore(prisma)),
  limits: new LimitsService(kv, clock),
  throttler: new TelegramThrottler(kv, clock, sleep),
  enqueueRenderPng: async (data) => {
    await renderQueue.add('card', data);
  },
  log: (msg, fields) => log.info(fields ?? {}, msg),
});

async function main(): Promise<void> {
  if (env.BOT_MODE === 'polling') {
    log.info('bot: polling-режим (dev)');
    const stopPolling = async (): Promise<void> => {
      log.info('graceful shutdown');
      // bot.stop() может бросить (например 409, если polling перехвачен другим
      // инстансом) — остальные ресурсы всё равно закрываем (review 04)
      await bot.stop().catch((e: unknown) => log.warn({ error: String(e) }, 'bot.stop failed'));
      await redis.quit().catch(() => undefined);
      await queueRedis.quit().catch(() => undefined);
      await prisma.$disconnect().catch(() => undefined);
      process.exit(0);
    };
    process.once('SIGTERM', stopPolling);
    process.once('SIGINT', stopPolling);
    // удаляем вебхук, если оставался от prod-конфига
    await bot.api.deleteWebhook({ drop_pending_updates: false });
    await bot.start({ onStart: (me) => log.info({ username: me.username }, 'bot: запущен') });
    return;
  }

  // webhook-режим: Fastify + проверка secret_token заголовка
  const server = createWebhookServer(bot, env.WEBHOOK_SECRET!);
  await server.listen({ host: '0.0.0.0', port: 8080 });
  await bot.api.setWebhook(`${env.WEBHOOK_URL!}${WEBHOOK_PATH}`, {
    secret_token: env.WEBHOOK_SECRET!,
  });
  log.info('bot: webhook-режим, слушаю :8080');

  const shutdown = async (): Promise<void> => {
    log.info('graceful shutdown');
    await server.close().catch(() => undefined);
    await redis.quit().catch(() => undefined);
    await queueRedis.quit().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((e: unknown) => {
  log.error({ error: String(e) }, 'fatal');
  process.exit(1);
});

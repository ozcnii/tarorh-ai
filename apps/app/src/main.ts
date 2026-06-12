/**
 * Точка входа app: polling (dev) / webhook (prod) — system-design §11.6.
 * Webhook защищён secret_token (§11.3).
 */
import Fastify from 'fastify';
import { Redis } from 'ioredis';
import pino from 'pino';
import { webhookCallback } from 'grammy';
import { loadEnv } from '@taroth/shared';
import { createPrismaClient } from '@taroth/db';
import { createPrismaUserStore, createRedisKv, createTelegramThrottler } from '@taroth/core';
import { createBot } from './bot/create-bot.js';

const env = loadEnv();
const log = pino({ name: 'app' });

const prisma = createPrismaClient(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL);
const kv = createRedisKv(redis);
const now = () => new Date();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const bot = createBot({
  token: env.BOT_TOKEN,
  users: createPrismaUserStore(prisma),
  kv,
  throttler: createTelegramThrottler({ kv, now, sleep }),
  now,
  log: (msg, fields) => log.info(fields ?? {}, msg),
});

const WEBHOOK_PATH = '/telegram/webhook';

async function main(): Promise<void> {
  if (env.BOT_MODE === 'polling') {
    log.info('bot: polling-режим (dev)');
    // удаляем вебхук, если оставался от prod-конфига
    await bot.api.deleteWebhook({ drop_pending_updates: false });
    await bot.start({ onStart: (me) => log.info({ username: me.username }, 'bot: запущен') });
    return;
  }

  // webhook-режим: Fastify + проверка secret_token заголовка
  const server = Fastify({ logger: false });
  server.post(WEBHOOK_PATH, webhookCallback(bot, 'fastify', { secretToken: env.WEBHOOK_SECRET! }));
  await server.listen({ host: '0.0.0.0', port: 8080 });
  await bot.api.setWebhook(`${env.WEBHOOK_URL!}${WEBHOOK_PATH}`, {
    secret_token: env.WEBHOOK_SECRET!,
  });
  log.info('bot: webhook-режим, слушаю :8080');

  const shutdown = async (): Promise<void> => {
    log.info('graceful shutdown');
    await server.close();
    await redis.quit();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((e: unknown) => {
  log.error({ error: String(e) }, 'fatal');
  process.exit(1);
});

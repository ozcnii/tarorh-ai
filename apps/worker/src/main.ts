/**
 * Точка входа worker: консьюмеры BullMQ + graceful shutdown (system-design §4.4, §11.2).
 */
import { Worker } from 'bullmq';
import { Bot, InputFile } from 'grammy';
import { Redis } from 'ioredis';
import pino from 'pino';
import { loadEnv } from '@taroth/shared';
import { QUEUE_RENDER_PNG, type RenderPngJobData } from '@taroth/shared';
import { RedisKv, TelegramThrottler } from '@taroth/core';
import { LocalFsStorage, S3Storage, type FileStorage } from '@taroth/storage';
import { RenderPngConsumer } from './render-consumer.js';

const env = loadEnv();
const log = pino({ name: 'worker' });

// BullMQ требует отдельное соединение с maxRetriesPerRequest:null
const queueRedis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
const kvRedis = new Redis(env.REDIS_URL);
const kv = new RedisKv(kvRedis);
const clock = () => new Date();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const throttler = new TelegramThrottler(kv, clock, sleep);

const storage: FileStorage =
  env.STORAGE_DRIVER === 's3'
    ? new S3Storage({
        endpoint: env.S3_ENDPOINT!,
        region: env.S3_REGION,
        bucket: env.S3_BUCKET!,
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      })
    : new LocalFsStorage(env.STORAGE_LOCAL_DIR!, env.STORAGE_PUBLIC_URL);

// только Bot API (без polling); все исходящие — через единый троттлер
const bot = new Bot(env.BOT_TOKEN);
bot.api.config.use(async (prev, method, payload, signal) => {
  await throttler.acquire();
  return prev(method, payload, signal);
});

const consumer = new RenderPngConsumer({
  storage,
  sendPhoto: async (m) => {
    await bot.api.sendPhoto(m.chatId, new InputFile(m.photo, 'matrix.png'), {
      caption: m.caption,
      reply_markup: m.replyMarkup,
    });
  },
  sendFailureNotice: async (chatId) => {
    await bot.api.sendMessage(chatId, 'Не получилось нарисовать карту 😔 Попробуй ещё раз чуть позже.');
  },
  botName: env.BOT_NAME,
  clock,
  log: (msg, fields) => log.info(fields ?? {}, msg),
});

const renderWorker = new Worker<RenderPngJobData>(
  QUEUE_RENDER_PNG,
  async (job) => consumer.handle(job.data),
  { connection: queueRedis, concurrency: 4 },
);

renderWorker.on('failed', (job, err) => {
  if (!job) return;
  const attempts = job.opts.attempts ?? 1;
  log.warn({ job_id: job.id, attempt: job.attemptsMade, error: String(err) }, 'render:attempt_failed');
  if (job.attemptsMade >= attempts) void consumer.onFinalFailure(job.data, String(err));
});

log.info({ queue: QUEUE_RENDER_PNG, storage: env.STORAGE_DRIVER }, 'worker: запущен');

// graceful shutdown: дорабатываем текущие job (system-design §11.2)
const shutdown = async (): Promise<void> => {
  log.info('graceful shutdown');
  await renderWorker.close();
  await queueRedis.quit();
  await kvRedis.quit();
  process.exit(0);
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

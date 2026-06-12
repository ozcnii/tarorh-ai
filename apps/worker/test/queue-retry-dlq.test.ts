/**
 * Интеграционный: политика очередей на реальном BullMQ + Redis (testcontainers) —
 * DoD фичи 04: «падение рендера → ретраи ×3 → DLQ + сообщение пользователю».
 */
import { Queue, QueueEvents, UnrecoverableError, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { QUEUE_DEFAULT_JOB_OPTIONS } from '@taroth/shared';

let container: StartedRedisContainer;
let connection: Redis;

beforeAll(async () => {
  container = await new RedisContainer('redis:7-alpine').start();
  connection = new Redis(container.getConnectionUrl(), { maxRetriesPerRequest: null });
}, 180_000);

afterAll(async () => {
  await connection?.quit();
  await container?.stop();
});

describe('политика очередей (QUEUE_DEFAULT_JOB_OPTIONS)', () => {
  it('всегда падающий job: ровно 3 попытки → failed (DLQ) → уведомление один раз', async () => {
    const queueName = 'test-dlq';
    const queue = new Queue(queueName, {
      connection,
      defaultJobOptions: { ...QUEUE_DEFAULT_JOB_OPTIONS, backoff: { type: 'fixed', delay: 10 } },
    });
    const events = new QueueEvents(queueName, { connection });
    await events.waitUntilReady();

    let attempts = 0;
    const notices: string[] = [];
    const worker = new Worker(
      queueName,
      async () => {
        attempts++;
        throw new Error('render exploded');
      },
      { connection },
    );
    worker.on('failed', (job, err) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
        notices.push(`${job.data.chatId}:${err.message}`); // аналог sendFailureNotice
      }
    });

    const job = await queue.add('boom', { chatId: 42 });
    await new Promise<void>((resolve) => {
      events.on('failed', ({ jobId }) => {
        if (jobId === job.id) {
          void job.queue.getJob(job.id!).then((j) => {
            if (j && j.attemptsMade >= 3) resolve();
          });
        }
      });
    });
    // даём failed-хендлеру воркера домолотить
    await new Promise((r) => setTimeout(r, 300));

    expect(attempts).toBe(3); // ретраи ×3
    const failed = await queue.getFailed();
    expect(failed.map((j) => j.id)).toContain(job.id); // остался в DLQ (removeOnFail: false)
    expect(notices).toEqual(['42:render exploded']); // уведомление ровно одно

    await worker.close();
    await events.close();
    await queue.close();
  }, 60_000);

  it('UnrecoverableError: ровно 1 попытка, сразу в DLQ (без бэкоффов)', async () => {
    const queueName = 'test-unrecoverable';
    const queue = new Queue(queueName, { connection, defaultJobOptions: QUEUE_DEFAULT_JOB_OPTIONS });
    const events = new QueueEvents(queueName, { connection });
    await events.waitUntilReady();
    let attempts = 0;
    const worker = new Worker(
      queueName,
      async () => {
        attempts++;
        throw new UnrecoverableError('битый payload');
      },
      { connection },
    );
    const failedNames: string[] = [];
    worker.on('failed', (_job, err) => failedNames.push(err.name));
    const job = await queue.add('bad', {});
    await new Promise<void>((resolve) => events.on('failed', ({ jobId }) => jobId === job.id && resolve()));
    await new Promise((r) => setTimeout(r, 200));

    expect(attempts).toBe(1); // НЕ три
    expect(failedNames).toEqual(['UnrecoverableError']);
    expect((await queue.getFailed()).map((j) => j.id)).toContain(job.id);

    await worker.close();
    await events.close();
    await queue.close();
  }, 60_000);

  it('успешный job выполняется один раз и не попадает в DLQ', async () => {
    const queueName = 'test-ok';
    const queue = new Queue(queueName, { connection, defaultJobOptions: QUEUE_DEFAULT_JOB_OPTIONS });
    let runs = 0;
    const worker = new Worker(
      queueName,
      async () => {
        runs++;
      },
      { connection },
    );
    const events = new QueueEvents(queueName, { connection });
    await events.waitUntilReady();
    const job = await queue.add('fine', {});
    await job.waitUntilFinished(events);

    expect(runs).toBe(1);
    expect((await queue.getFailed()).length).toBe(0);

    await worker.close();
    await events.close();
    await queue.close();
  }, 60_000);
});

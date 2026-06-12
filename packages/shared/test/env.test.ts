import { describe, expect, it } from 'vitest';
import { EnvValidationError, loadEnv } from '@taroth/shared';

const valid = {
  BOT_TOKEN: '123456:ABC-token',
  BOT_NAME: 'taroth_bot',
  DATABASE_URL: 'postgresql://taroth:taroth@localhost:15432/taroth',
  REDIS_URL: 'redis://localhost:16379',
  STORAGE_LOCAL_DIR: './data/files',
};

describe('loadEnv: позитивные кейсы', () => {
  it('валидный минимальный конфиг проходит, дефолты применяются', () => {
    const env = loadEnv(valid);
    expect(env.BOT_MODE).toBe('polling');
    expect(env.NODE_ENV).toBe('development');
    expect(env.STORAGE_DRIVER).toBe('local');
    expect(env.ADMIN_IDS).toEqual([]);
  });

  it('ADMIN_IDS парсится из CSV в bigint, с пробелами и пустыми элементами', () => {
    const env = loadEnv({ ...valid, ADMIN_IDS: ' 123, 456 ,,789 ' });
    expect(env.ADMIN_IDS).toEqual([123n, 456n, 789n]);
  });

  it('webhook-режим проходит при наличии WEBHOOK_SECRET и WEBHOOK_URL', () => {
    const env = loadEnv({
      ...valid,
      BOT_MODE: 'webhook',
      WEBHOOK_SECRET: 's3cret',
      WEBHOOK_URL: 'https://bot.example.com',
    });
    expect(env.BOT_MODE).toBe('webhook');
  });

  it('s3-драйвер не требует STORAGE_LOCAL_DIR, но требует S3_*', () => {
    const { STORAGE_LOCAL_DIR: _omit, ...rest } = valid;
    const env = loadEnv({
      ...rest,
      STORAGE_DRIVER: 's3',
      S3_ENDPOINT: 'https://s3.example.com',
      S3_BUCKET: 'taroth',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    });
    expect(env.STORAGE_DRIVER).toBe('s3');
    expect(env.S3_REGION).toBe('us-east-1'); // дефолт
  });

  it('s3 без S3_BUCKET/ключей — отказ с перечислением', () => {
    const { STORAGE_LOCAL_DIR: _omit, ...rest } = valid;
    expect(() => loadEnv({ ...rest, STORAGE_DRIVER: 's3' })).toThrowError(/S3_ENDPOINT/);
    expect(() => loadEnv({ ...rest, STORAGE_DRIVER: 's3' })).toThrowError(/S3_BUCKET/);
  });
});

describe('loadEnv: негативные кейсы — процесс не должен стартовать', () => {
  it.each(['BOT_TOKEN', 'BOT_NAME', 'DATABASE_URL', 'REDIS_URL'] as const)(
    'отсутствие %s — ошибка с упоминанием ключа',
    (key) => {
      const { [key]: _omit, ...rest } = valid;
      expect(() => loadEnv(rest)).toThrowError(EnvValidationError);
      expect(() => loadEnv(rest)).toThrowError(new RegExp(key));
    },
  );

  it('BOT_MODE=webhook без WEBHOOK_SECRET — отказ', () => {
    expect(() => loadEnv({ ...valid, BOT_MODE: 'webhook', WEBHOOK_URL: 'https://x.io' })).toThrowError(/WEBHOOK_SECRET/);
  });

  it('BOT_MODE=webhook без WEBHOOK_URL — отказ; http:// — отказ', () => {
    expect(() => loadEnv({ ...valid, BOT_MODE: 'webhook', WEBHOOK_SECRET: 's' })).toThrowError(/WEBHOOK_URL/);
    expect(() =>
      loadEnv({ ...valid, BOT_MODE: 'webhook', WEBHOOK_SECRET: 's', WEBHOOK_URL: 'http://x.io' }),
    ).toThrowError(/https/);
  });

  it('DATABASE_URL не-postgres — отказ', () => {
    expect(() => loadEnv({ ...valid, DATABASE_URL: 'mysql://x' })).toThrowError(/postgresql/);
  });

  it('REDIS_URL мусорный — отказ', () => {
    expect(() => loadEnv({ ...valid, REDIS_URL: 'http://localhost' })).toThrowError(/REDIS_URL/);
  });

  it('BOT_MODE с опечаткой — отказ', () => {
    expect(() => loadEnv({ ...valid, BOT_MODE: 'poling' })).toThrowError(EnvValidationError);
  });

  it('ADMIN_IDS с нечисловым id — отказ', () => {
    expect(() => loadEnv({ ...valid, ADMIN_IDS: '123,abc' })).toThrowError(/цифры/);
  });

  it('STORAGE_DRIVER=local без STORAGE_LOCAL_DIR — отказ', () => {
    const { STORAGE_LOCAL_DIR: _omit, ...rest } = valid;
    expect(() => loadEnv(rest)).toThrowError(/STORAGE_LOCAL_DIR/);
  });

  it('ошибка перечисляет все проблемы разом, а не первую', () => {
    try {
      loadEnv({});
      expect.unreachable('должно было упасть');
    } catch (e) {
      const err = e as EnvValidationError;
      expect(err.issues.length).toBeGreaterThanOrEqual(3);
      expect(err.message).toMatch(/BOT_TOKEN/);
      expect(err.message).toMatch(/DATABASE_URL/);
    }
  });
});

import { z } from 'zod';

/**
 * Валидация env на старте каждого процесса (system-design §11.1):
 * неполный/битый конфиг — процесс не стартует, ошибка перечисляет все проблемы разом.
 */

const csvOfIds = z
  .string()
  .default('')
  .transform((raw) => raw.split(',').map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(z.string().regex(/^\d+$/, 'telegram user_id — только цифры')))
  .transform((ids) => ids.map((id) => BigInt(id)));

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

    BOT_MODE: z.enum(['polling', 'webhook']).default('polling'),
    BOT_TOKEN: z.string().min(1, 'BOT_TOKEN обязателен'),
    BOT_NAME: z.string().min(1, 'BOT_NAME обязателен (брендирование, реф-ссылки)'),
    WEBHOOK_SECRET: z.string().optional(),
    WEBHOOK_URL: z.string().url().startsWith('https://', 'WEBHOOK_URL — только https').optional(),

    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL должен начинаться с postgresql://'),
    REDIS_URL: z.string().regex(/^redis:\/\//, 'REDIS_URL должен начинаться с redis://'),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().optional(),
    /** публичный базовый URL для getUrl при LocalFS (раздача nginx, фича 24) */
    STORAGE_PUBLIC_URL: z.string().url().optional(),
    S3_ENDPOINT: z.string().url().optional(),
    S3_REGION: z.string().default('us-east-1'),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),

    ADMIN_IDS: csvOfIds,
  })
  .superRefine((env, ctx) => {
    if (env.BOT_MODE === 'webhook' && !env.WEBHOOK_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WEBHOOK_SECRET'],
        message: 'WEBHOOK_SECRET обязателен при BOT_MODE=webhook (защита вебхука)',
      });
    }
    if (env.BOT_MODE === 'webhook' && !env.WEBHOOK_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WEBHOOK_URL'],
        message: 'WEBHOOK_URL обязателен при BOT_MODE=webhook (публичный https-адрес)',
      });
    }
    if (env.STORAGE_DRIVER === 'local' && !env.STORAGE_LOCAL_DIR) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STORAGE_LOCAL_DIR'],
        message: 'STORAGE_LOCAL_DIR обязателен при STORAGE_DRIVER=local',
      });
    }
    if (env.STORAGE_DRIVER === 's3') {
      for (const key of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} обязателен при STORAGE_DRIVER=s3`,
          });
        }
      }
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export class EnvValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Невалидная конфигурация окружения:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

/** Парсит и валидирует окружение; кидает EnvValidationError со списком всех проблем. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new EnvValidationError(issues);
  }
  return result.data;
}

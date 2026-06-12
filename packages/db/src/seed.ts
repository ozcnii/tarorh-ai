/**
 * Идемпотентный seed (upsert): дефолтные настройки AppSetting.
 * Контент ArcanaDescription загружается фичей 05 своим импортёром.
 * Запуск: pnpm --filter @taroth/db seed (DATABASE_URL обязателен).
 */
import { PrismaClient } from '@prisma/client';

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  // Аркан дня для Free: день недели и частота, редактируется админкой (decisions Б5)
  free_daily_arcana_schedule: { frequency: 'weekly', day: 'friday' },
  // Размер реферальной скидки в рублях (decisions §6.2, ред. 12.06.2026)
  referral_discount_rub: 299,
};

export async function seed(prisma: PrismaClient): Promise<void> {
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, value: value as object },
      // существующие значения не перетираем: их правит админка
      update: {},
    });
  }
}

// CLI-запуск
if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('seed: DATABASE_URL не задан');
    process.exit(1);
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  seed(prisma)
    .then(() => console.log('seed: настройки применены'))
    .finally(() => prisma.$disconnect());
}

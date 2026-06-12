/**
 * Интеграционные тесты на реальном PostgreSQL (testcontainers):
 * миграции на чистую БД, unique-констрейнты, FK-каскады, идемпотентный seed.
 * Требует Docker (локально и в CI есть).
 */
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, createPrismaClient, seed, type PrismaClient } from '@taroth/db';

const pkgDir = fileURLToPath(new URL('..', import.meta.url));

let container: StartedPostgreSqlContainer;
let prisma: PrismaClient;

beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine').start();
  const url = container.getConnectionUri();
  // миграции на чистую БД — сам по себе DoD-кейс
  execSync('npx prisma migrate deploy', {
    cwd: pkgDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
  prisma = createPrismaClient(url);
}, 180_000);

afterAll(async () => {
  await prisma?.$disconnect();
  await container?.stop();
});

const user = (id: bigint) => ({
  id,
  referralCode: `ref_${id}`,
  firstName: 'Тест',
});

describe('миграции и базовые операции', () => {
  it('все модели доступны после migrate deploy на чистой БД', async () => {
    await prisma.user.create({ data: user(1n) });
    const found = await prisma.user.findUnique({ where: { id: 1n } });
    expect(found?.firstName).toBe('Тест');
    expect(found?.notificationsOptIn).toBe(false); // дефолт: push только по opt-in
  });
});

describe('unique-констрейнты (негативные кейсы)', () => {
  it('Payment.externalId — дубль отбивается (идемпотентность вебхука)', async () => {
    await prisma.user.create({ data: user(2n) });
    const pay = {
      userId: 2n,
      amount: 470,
      currency: 'XTR',
      provider: 'telegram_stars',
      externalId: 'tg_charge_1',
      status: 'SUCCEEDED' as const,
      product: 'subscription_pro',
    };
    await prisma.payment.create({ data: pay });
    await expect(prisma.payment.create({ data: pay })).rejects.toThrowError(/unique/i);
  });

  it('ReferralReward.invitedId — вторая награда за того же приглашённого отбивается', async () => {
    await prisma.user.create({ data: user(3n) });
    const reward = { referrerId: 3n, invitedId: 100n, rewardType: 'PRO_DAY' as const };
    await prisma.referralReward.create({ data: reward });
    await expect(prisma.referralReward.create({ data: reward })).rejects.toThrowError(/unique/i);
  });

  it('GiftCode.code, User.referralCode, DailyArcana(userId,date), ArcanaDescription(arcana,position)', async () => {
    await prisma.user.create({ data: user(4n) });
    await prisma.giftCode.create({
      data: { buyerId: 4n, tier: 'PRO', periodDays: 30, code: 'GIFTX' },
    });
    await expect(
      prisma.giftCode.create({ data: { buyerId: 4n, tier: 'PRO', periodDays: 30, code: 'GIFTX' } }),
    ).rejects.toThrowError(/unique/i);

    await expect(prisma.user.create({ data: { ...user(5n), referralCode: 'ref_4' } })).rejects.toThrowError(/unique/i);

    const day = new Date('2026-06-12');
    await prisma.dailyArcana.create({ data: { userId: 4n, date: day, arcanaNumber: 7, description: 'x' } });
    await expect(
      prisma.dailyArcana.create({ data: { userId: 4n, date: day, arcanaNumber: 8, description: 'y' } }),
    ).rejects.toThrowError(/unique/i);

    await prisma.arcanaDescription.create({ data: { arcanaNumber: 1, position: 'A', text: 't' } });
    await expect(
      prisma.arcanaDescription.create({ data: { arcanaNumber: 1, position: 'A', text: 'другой' } }),
    ).rejects.toThrowError(/unique/i);
  });
});

describe('FK-каскады и SetNull', () => {
  it('удаление Matrix каскадно удаляет Note', async () => {
    await prisma.user.create({ data: user(6n) });
    const m = await prisma.matrix.create({
      data: {
        userId: 6n,
        type: 'PERSONAL',
        name: 'Катя',
        birthDate: new Date('1995-03-21'),
        positions: { A: 21 },
      },
    });
    await prisma.note.create({ data: { matrixId: m.id, content: 'заметка' } });
    await prisma.matrix.delete({ where: { id: m.id } });
    expect(await prisma.note.count({ where: { matrixId: m.id } })).toBe(0);
  });

  it('Payment.userId обнуляется (обезличивание 152-ФЗ), платёж остаётся', async () => {
    await prisma.user.create({ data: user(7n) });
    const p = await prisma.payment.create({
      data: {
        userId: 7n,
        amount: 199,
        currency: 'XTR',
        provider: 'telegram_stars',
        externalId: 'tg_charge_anon',
        status: 'SUCCEEDED',
        product: 'subscription_light',
      },
    });
    await prisma.payment.update({ where: { id: p.id }, data: { userId: null } });
    const kept = await prisma.payment.findUnique({ where: { id: p.id } });
    expect(kept?.userId).toBeNull();
    expect(Number(kept?.amount)).toBe(199);
  });

  it('tombstone хранит хэш удалённого user_id', async () => {
    await prisma.deletedUserTombstone.create({ data: { userIdHash: 'salted_hash_1' } });
    expect(await prisma.deletedUserTombstone.count()).toBe(1);
  });
});

describe('seed', () => {
  it('идемпотентен: повторный запуск не дублирует и не перетирает правки админки', async () => {
    await seed(prisma);
    const keys = Object.keys(DEFAULT_SETTINGS);
    expect(await prisma.appSetting.count()).toBe(keys.length);

    // админка поменяла значение
    await prisma.appSetting.update({ where: { key: 'referral_discount_rub' }, data: { value: 500 } });
    await seed(prisma);
    expect(await prisma.appSetting.count()).toBe(keys.length);
    const setting = await prisma.appSetting.findUnique({ where: { key: 'referral_discount_rub' } });
    expect(setting?.value).toBe(500); // не перетёрто дефолтом
  });
});

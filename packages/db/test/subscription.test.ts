import { describe, expect, it } from 'vitest';
import {
  hasEverHadPaidPeriod,
  isReadOnly,
  nextPeriodStart,
  pickActivePeriod,
  type PeriodLike,
} from '@taroth/db';

const NOW = new Date('2026-06-12T12:00:00Z');
const d = (s: string) => new Date(s);

const period = (
  startsAt: string,
  expiresAt: string,
  source: PeriodLike['source'] = 'STARS',
  tier: PeriodLike['tier'] = 'PRO',
): PeriodLike => ({ tier, startsAt: d(startsAt), expiresAt: d(expiresAt), source });

describe('pickActivePeriod', () => {
  it('пустая история → null (Free)', () => {
    expect(pickActivePeriod([], NOW)).toBeNull();
  });

  it('активный период находится', () => {
    const p = period('2026-06-01', '2026-07-01');
    expect(pickActivePeriod([p], NOW)).toBe(p);
  });

  it('истёкший период → null', () => {
    expect(pickActivePeriod([period('2026-01-01', '2026-02-01')], NOW)).toBeNull();
  });

  it('expiresAt ровно сейчас — уже не активен (граница)', () => {
    expect(pickActivePeriod([period('2026-06-01', '2026-06-12T12:00:00Z')], NOW)).toBeNull();
  });

  it('будущий период (гифт впрок) — ещё не активен', () => {
    expect(pickActivePeriod([period('2026-07-01', '2026-08-01')], NOW)).toBeNull();
  });

  it('несколько активных → с самым поздним expiresAt (granted поверх оплаченного)', () => {
    const paid = period('2026-06-01', '2026-06-20', 'STARS');
    const grant = period('2026-06-10', '2026-07-10', 'ADMIN_GRANT', 'PREMIUM');
    expect(pickActivePeriod([paid, grant], NOW)).toBe(grant);
  });

  it('приоритет ТАРИФА над датой: PREMIUM-грант до июля побеждает LIGHT до августа (баг review)', () => {
    const light = period('2026-06-01', '2026-08-01', 'STARS', 'LIGHT');
    const premium = period('2026-06-10', '2026-07-01', 'ADMIN_GRANT', 'PREMIUM');
    expect(pickActivePeriod([light, premium], NOW)).toBe(premium);
  });

  it('равные тарифы → побеждает более поздний expiresAt', () => {
    const shorter = period('2026-06-01', '2026-06-20', 'STARS', 'PRO');
    const longer = period('2026-06-05', '2026-07-05', 'GIFT', 'PRO');
    expect(pickActivePeriod([shorter, longer], NOW)).toBe(longer);
  });
});

describe('isReadOnly (decisions §4.2)', () => {
  it('Free (истории нет) — НЕ read-only', () => {
    expect(isReadOnly([], NOW)).toBe(false);
  });

  it('истёкшая подписка — read-only', () => {
    expect(isReadOnly([period('2026-01-01', '2026-02-01')], NOW)).toBe(true);
  });

  it('активная подписка — не read-only', () => {
    expect(isReadOnly([period('2026-06-01', '2026-07-01')], NOW)).toBe(false);
  });
});

describe('hasEverHadPaidPeriod (развилка реферальной награды, decisions §6.2)', () => {
  it('нет периодов → false (+1 день Pro)', () => {
    expect(hasEverHadPaidPeriod([])).toBe(false);
  });

  it('только реферальные периоды → false (не самоблокируется)', () => {
    expect(
      hasEverHadPaidPeriod([
        period('2026-01-01', '2026-01-08', 'REFERRAL'),
        period('2026-02-01', '2026-02-02', 'REFERRAL'),
      ]),
    ).toBe(false);
  });

  it.each(['STARS', 'GIFT', 'ADMIN_GRANT'] as const)('период %s → true (скидка)', (source) => {
    expect(hasEverHadPaidPeriod([period('2026-01-01', '2026-02-01', source)])).toBe(true);
  });
});

describe('nextPeriodStart (продление от max(now, expiresAt))', () => {
  it('без активной подписки — от now', () => {
    expect(nextPeriodStart([], NOW)).toEqual(NOW);
    expect(nextPeriodStart([period('2026-01-01', '2026-02-01')], NOW)).toEqual(NOW);
  });

  it('с активной — от её expiresAt', () => {
    const p = period('2026-06-01', '2026-07-01');
    expect(nextPeriodStart([p], NOW)).toEqual(p.expiresAt);
  });

  it('будущий наслоённый период (гифт поверх подписки) сдвигает старт за себя (баг review)', () => {
    const active = period('2026-06-01', '2026-07-01', 'STARS');
    const futureGift = period('2026-07-01', '2026-08-01', 'GIFT');
    expect(nextPeriodStart([active, futureGift], NOW)).toEqual(futureGift.expiresAt);
  });
});

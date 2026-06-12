/**
 * Чистые хелперы подписки (system-design §5):
 *  - активная подписка = период с max(expiresAt) > now;
 *  - read-only = периоды были, активного нет (decisions §4.2);
 *  - «была подписка» для рефералки = есть период с source != REFERRAL (decisions §6.2).
 * Работают над массивом периодов — тестируются без БД.
 */
import type { SubscriptionPeriod } from '@prisma/client';

export type PeriodLike = Pick<SubscriptionPeriod, 'tier' | 'startsAt' | 'expiresAt' | 'source'>;

/** Активный период с самым поздним expiresAt (или null). */
export function pickActivePeriod<T extends PeriodLike>(periods: readonly T[], now: Date): T | null {
  let best: T | null = null;
  for (const p of periods) {
    if (p.expiresAt <= now || p.startsAt > now) continue;
    if (!best || p.expiresAt > best.expiresAt) best = p;
  }
  return best;
}

/** Read-only режим: история есть, активного периода нет. */
export function isReadOnly(periods: readonly PeriodLike[], now: Date): boolean {
  return periods.length > 0 && pickActivePeriod(periods, now) === null;
}

/** «Была подписка» для развилки реферальной награды: реферальные периоды не считаются. */
export function hasEverHadPaidPeriod(periods: readonly PeriodLike[]): boolean {
  return periods.some((p) => p.source !== 'REFERRAL');
}

/** Точка старта нового периода: продление от конца текущего, иначе от now. */
export function nextPeriodStart(periods: readonly PeriodLike[], now: Date): Date {
  const active = pickActivePeriod(periods, now);
  return active && active.expiresAt > now ? active.expiresAt : now;
}

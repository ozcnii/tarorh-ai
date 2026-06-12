/**
 * Чистые хелперы подписки (system-design §5):
 *  - активный период = покрывает «сейчас»; при нескольких — высший тариф,
 *    при равных тарифах — более поздний expiresAt;
 *  - read-only = периоды были, активного нет (decisions §4.2);
 *  - «была подписка» для рефералки = есть период с source != REFERRAL (decisions §6.2);
 *  - новый период стартует от max(now, самый поздний expiresAt по ВСЕЙ истории) —
 *    включая будущие наслоённые периоды (гифт поверх активной подписки).
 * Работают над массивом периодов — тестируются без БД.
 */
import type { SubscriptionPeriod, SubTier } from '@prisma/client';

export type PeriodLike = Pick<SubscriptionPeriod, 'tier' | 'startsAt' | 'expiresAt' | 'source'>;

const TIER_RANK: Record<SubTier, number> = { LIGHT: 1, PRO: 2, PREMIUM: 3 };

/**
 * Период, определяющий текущий тариф пользователя:
 * среди покрывающих «сейчас» — высший тариф, при равенстве — поздний expiresAt.
 */
export function pickActivePeriod<T extends PeriodLike>(periods: readonly T[], now: Date): T | null {
  let best: T | null = null;
  for (const p of periods) {
    if (p.expiresAt <= now || p.startsAt > now) continue;
    if (
      !best ||
      TIER_RANK[p.tier] > TIER_RANK[best.tier] ||
      (TIER_RANK[p.tier] === TIER_RANK[best.tier] && p.expiresAt > best.expiresAt)
    ) {
      best = p;
    }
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

/**
 * Точка старта нового периода: max(now, самый поздний expiresAt всей истории).
 * Именно всей: будущий наслоённый период (гифт) тоже сдвигает старт,
 * иначе покупка перекрыла бы уже оплаченное время.
 */
export function nextPeriodStart(periods: readonly PeriodLike[], now: Date): Date {
  let latest = now;
  for (const p of periods) {
    if (p.expiresAt > latest) latest = p.expiresAt;
  }
  return latest;
}

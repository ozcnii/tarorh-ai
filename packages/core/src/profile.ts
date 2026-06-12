/**
 * Профиль и онбординг (system-design §4.2 profile):
 * регистрация с реферальной атрибуцией (?start= и ?startapp= — decisions Б4),
 * принятие ToS. Начисление бонусов — фича 19, здесь только атрибуция.
 */
import type { NewUserInput, UserRecord, UserStore } from './ports.js';

/** Парсит реферальный payload вида `ref_123456`. */
export function parseRefPayload(payload: string | undefined): bigint | null {
  if (!payload) return null;
  const m = /^ref_(\d{1,19})$/.exec(payload.trim());
  return m ? BigInt(m[1]!) : null;
}

/** Детерминированный реферальный код пользователя. */
export function referralCodeFor(userId: bigint): string {
  return `r${userId.toString(36)}`;
}

export interface EnsureUserResult {
  user: UserRecord;
  created: boolean;
}

/**
 * Идемпотентная регистрация: существующий пользователь возвращается как есть
 * (атрибуция НЕ перезаписывается), новый — создаётся с атрибуцией из payload.
 * Самоприглашение и несуществующий реферер игнорируются.
 */
export async function ensureUser(
  store: UserStore,
  input: NewUserInput,
  startPayload?: string,
): Promise<EnsureUserResult> {
  const existing = await store.findById(input.id);
  if (existing) return { user: existing, created: false };

  let referrerId: bigint | null = null;
  const candidate = parseRefPayload(startPayload);
  if (candidate !== null && candidate !== input.id) {
    const referrer = await store.findById(candidate);
    if (referrer) referrerId = candidate;
  }

  const user = await store.create({
    ...input,
    referrerId,
    referralCode: referralCodeFor(input.id),
  });
  return { user, created: true };
}

export function hasAcceptedTos(user: UserRecord): boolean {
  return user.tosAcceptedAt !== null;
}

export async function acceptTos(store: UserStore, userId: bigint, now: Date): Promise<void> {
  await store.setTosAccepted(userId, now);
}

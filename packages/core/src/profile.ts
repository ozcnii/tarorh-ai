/**
 * Профиль и онбординг (system-design §4.2 profile):
 * регистрация с реферальной атрибуцией (?start= и ?startapp= — decisions Б4),
 * принятие ToS. Начисление бонусов — фича 19, здесь только атрибуция.
 */
import type { Clock, NewUserInput, UserRecord, UserStore } from './ports.js';

/** Парсит реферальный payload вида `ref_123456`. Чистая функция. */
export function parseRefPayload(payload: string | undefined): bigint | null {
  if (!payload) return null;
  const m = /^ref_(\d{1,19})$/.exec(payload.trim());
  return m ? BigInt(m[1]!) : null;
}

/** Детерминированный реферальный код пользователя. Чистая функция. */
export function referralCodeFor(userId: bigint): string {
  return `r${userId.toString(36)}`;
}

/** Чистый предикат над записью. */
export function hasAcceptedTos(user: UserRecord): boolean {
  return user.tosAcceptedAt !== null;
}

export interface EnsureUserResult {
  user: UserRecord;
  created: boolean;
}

export class ProfileService {
  constructor(
    private readonly users: UserStore,
    private readonly clock: Clock,
  ) {}

  /**
   * Идемпотентная регистрация: существующий пользователь возвращается как есть
   * (атрибуция НЕ перезаписывается), новый — создаётся с атрибуцией из payload.
   * Самоприглашение и несуществующий реферер игнорируются.
   */
  async ensureUser(input: NewUserInput, startPayload?: string): Promise<EnsureUserResult> {
    const existing = await this.users.findById(input.id);
    if (existing) return { user: existing, created: false };

    let referrerId: bigint | null = null;
    const candidate = parseRefPayload(startPayload);
    if (candidate !== null && candidate !== input.id) {
      const referrer = await this.users.findById(candidate);
      if (referrer) referrerId = candidate;
    }

    const user = await this.users.create({
      ...input,
      referrerId,
      referralCode: referralCodeFor(input.id),
    });
    return { user, created: true };
  }

  async acceptTos(userId: bigint): Promise<void> {
    await this.users.setTosAccepted(userId, this.clock());
  }
}

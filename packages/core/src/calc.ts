/**
 * Оркестрация расчёта (system-design §4.2 calc, decisions §4.1):
 * Free — эфемерно в Redis с TTL 24 ч, в Postgres не пишется.
 * Персист для подписчиков и миграция после оплаты — фича 07.
 */
import { calculatePersonal, type BirthDate, type PersonalMatrix } from '@taroth/matrix';
import type { Clock, KeyValueStore } from './ports.js';

export const EPHEMERAL_TTL_SECONDS = 24 * 60 * 60;

export function ephemeralCalcKey(userId: bigint, d: BirthDate): string {
  const dd = String(d.day).padStart(2, '0');
  const mm = String(d.month).padStart(2, '0');
  return `calc:${userId}:${dd}.${mm}.${d.year}`;
}

export interface CalcDeps {
  kv: KeyValueStore;
  now: Clock;
}

/** Расчёт + эфемерное сохранение. Ошибки валидации даты пробрасываются из ядра. */
export async function performEphemeralCalc(
  deps: CalcDeps,
  userId: bigint,
  birthDate: BirthDate,
): Promise<PersonalMatrix> {
  const matrix = calculatePersonal(birthDate, deps.now());
  await deps.kv.set(ephemeralCalcKey(userId, birthDate), JSON.stringify(matrix), EPHEMERAL_TTL_SECONDS);
  return matrix;
}

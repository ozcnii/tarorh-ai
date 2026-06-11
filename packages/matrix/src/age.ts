/**
 * Возрастное кольцо 0–80 (algorithm.md §8): 8 сегментов по 10 лет,
 * 8 точек в сегменте (шаг 1.25 года), всего 64 точки.
 * После 80 лет кольцо циклится (age mod 80) — поведение зафиксировано тестом,
 * продуктовое подтверждение — открытый вопрос фичи 12.
 */
import { digitSum, reduce, type Arcana } from './reduce.js';
import type { BirthDate } from './validate.js';
import type { PersonalMatrix } from './personal.js';

export interface AgePoint {
  /** возраст начала действия точки, лет */
  age: number;
  arcana: Arcana;
}

const STEP = 1.25;
const RING_YEARS = 80;

/**
 * Точки сегмента [P → Q] по возрастам +0 … +8.75:
 * +0 P · +1.25 p2 · +2.5 p1 · +3.75 p3 · +5 mid · +6.25 p5 · +7.5 p4 · +8.75 p6
 */
function segmentPoints(P: Arcana, Q: Arcana): Arcana[] {
  const mid = reduce(P + Q);
  const p1 = reduce(P + mid);
  const p2 = reduce(P + p1);
  const p3 = reduce(p1 + mid);
  const p4 = reduce(mid + Q);
  const p5 = reduce(mid + p4);
  const p6 = reduce(p4 + Q);
  return [P, p2, p1, p3, mid, p5, p4, p6];
}

/** Полное кольцо: 64 точки с возрастами 0, 1.25, …, 78.75. */
export function ageRing(m: PersonalMatrix): AgePoint[] {
  const { A, B, C, D } = m.base;
  const { F, G, H, I } = m.diagonal;
  // углы по часовой: A(0) F(10) B(20) G(30) C(40) H(50) D(60) I(70) → A(80)
  const corners: Arcana[] = [A, F, B, G, C, H, D, I, A];
  const ring: AgePoint[] = [];
  for (let s = 0; s < 8; s++) {
    const P = corners[s]!;
    const Q = corners[s + 1]!;
    segmentPoints(P, Q).forEach((arcana, i) => {
      ring.push({ age: s * 10 + i * STEP, arcana });
    });
  }
  return ring;
}

/** Аркан, действующий в заданном возрасте (лет, допускается дробный). */
export function arcanaAtAge(ring: AgePoint[], ageYears: number): Arcana {
  if (!Number.isFinite(ageYears) || ageYears < 0) {
    throw new RangeError(`arcanaAtAge: некорректный возраст ${ageYears}`);
  }
  const normalized = ageYears % RING_YEARS;
  const idx = Math.min(Math.floor(normalized / STEP), ring.length - 1);
  return ring[idx]!.arcana;
}

/** Возраст в годах (дробный) на момент `on`. */
export function ageAt(birth: BirthDate, on: Date): number {
  const birthUtc = Date.UTC(birth.year, birth.month - 1, birth.day);
  const onUtc = Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), on.getUTCDate());
  const MS_PER_YEAR = 365.2425 * 24 * 60 * 60 * 1000;
  return Math.max(0, (onUtc - birthUtc) / MS_PER_YEAR);
}

/** «Личный год»: reduce(день + месяц + год-аркан целевого года) — algorithm.md §8. */
export function personalYear(birth: BirthDate, targetYear: number): Arcana {
  return reduce(reduce(birth.day) + reduce(birth.month) + reduce(digitSum(targetYear)));
}

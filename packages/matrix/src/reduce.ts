/**
 * Редукция к аркану 1–22 (algorithm.md §2, канон проекта).
 * ВАЖНО: сумма цифр, повторяемая пока > 22. НЕ `n - 22` (ошибка PRD).
 */

export type Arcana = number; // инвариант: целое 1..22

export function digitSum(n: number): number {
  let v = Math.trunc(Math.abs(n));
  let sum = 0;
  while (v > 0) {
    sum += v % 10;
    v = Math.trunc(v / 10);
  }
  return sum;
}

export function reduce(n: number): Arcana {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(`reduce: ожидается целое ≥ 1, получено ${n}`);
  }
  let v = n;
  while (v > 22) v = digitSum(v);
  return v;
}

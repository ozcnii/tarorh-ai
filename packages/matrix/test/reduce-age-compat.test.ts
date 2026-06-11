import { describe, expect, it } from 'vitest';
import {
  ageAt,
  ageRing,
  arcanaAtAge,
  calculateCompatibility,
  calculatePersonal,
  digitSum,
  personalYear,
  reduce,
} from '@taroth/matrix';

const TODAY = new Date('2026-06-11T00:00:00Z');
const calc = (d: number, m: number, y: number) => calculatePersonal({ day: d, month: m, year: y }, TODAY);

describe('reduce (канон: сумма цифр, не n−22)', () => {
  it('ключевые значения', () => {
    expect(reduce(22)).toBe(22);
    expect(reduce(23)).toBe(5);
    expect(reduce(29)).toBe(11);
    expect(reduce(44)).toBe(8); // по ошибочному правилу PRD было бы 22
    expect(reduce(66)).toBe(12);
    expect(reduce(1995)).toBe(6); // 24 → 6
  });

  it('инвариант: результат всегда 1..22, повторная редукция идемпотентна', () => {
    for (let n = 1; n <= 500; n++) {
      const r = reduce(n);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(22);
      expect(reduce(r)).toBe(r);
    }
  });

  it('негатив: 0, отрицательные, дробные — RangeError', () => {
    for (const bad of [0, -5, 1.5, NaN]) {
      expect(() => reduce(bad)).toThrowError(RangeError);
    }
  });

  it('digitSum', () => {
    expect(digitSum(1995)).toBe(24);
    expect(digitSum(2000)).toBe(2);
    expect(digitSum(9)).toBe(9);
  });
});

describe('возрастное кольцо', () => {
  const m = calc(21, 3, 1995);
  const ring = ageRing(m);

  it('64 точки с шагом 1.25, углы на местах', () => {
    expect(ring).toHaveLength(64);
    expect(ring[0]).toEqual({ age: 0, arcana: m.base.A });
    expect(ring[8]!.age).toBe(10);
    expect(ring[8]!.arcana).toBe(m.diagonal.F);
    expect(ring[16]!.arcana).toBe(m.base.B);
    expect(ring[24]!.arcana).toBe(m.diagonal.G);
    expect(ring[32]!.arcana).toBe(m.base.C);
    expect(ring[40]!.arcana).toBe(m.diagonal.H);
    expect(ring[48]!.arcana).toBe(m.base.D);
    expect(ring[56]!.arcana).toBe(m.diagonal.I);
  });

  it('середина сегмента = reduce(P+Q): точка +5 первого сегмента', () => {
    expect(ring[4]!.age).toBe(5);
    expect(ring[4]!.arcana).toBe(reduce(m.base.A + m.diagonal.F));
  });

  it('границы возрастов: 0 / 1.24 / 1.25 / 9.99 / 10 / 79.99', () => {
    expect(arcanaAtAge(ring, 0)).toBe(ring[0]!.arcana);
    expect(arcanaAtAge(ring, 1.24)).toBe(ring[0]!.arcana);
    expect(arcanaAtAge(ring, 1.25)).toBe(ring[1]!.arcana);
    expect(arcanaAtAge(ring, 9.99)).toBe(ring[7]!.arcana);
    expect(arcanaAtAge(ring, 10)).toBe(ring[8]!.arcana);
    expect(arcanaAtAge(ring, 79.99)).toBe(ring[63]!.arcana);
  });

  it('после 80 кольцо циклится: 80 → точка 0, 85 → точка возраста 5', () => {
    expect(arcanaAtAge(ring, 80)).toBe(ring[0]!.arcana);
    expect(arcanaAtAge(ring, 85)).toBe(arcanaAtAge(ring, 5));
  });

  it('негатив: отрицательный возраст/NaN — RangeError', () => {
    expect(() => arcanaAtAge(ring, -1)).toThrowError(RangeError);
    expect(() => arcanaAtAge(ring, NaN)).toThrowError(RangeError);
  });

  it('ageAt: на день рождения — целое число лет (близко)', () => {
    const age = ageAt({ day: 21, month: 3, year: 1995 }, new Date('2025-03-21T00:00:00Z'));
    expect(Math.abs(age - 30)).toBeLessThan(0.01);
  });

  it('personalYear: фиксированное ожидание, не тавтология', () => {
    // 21 + 3 + reduce(digitSum(2026)=10) = 34 → 7
    expect(personalYear({ day: 21, month: 3, year: 1995 }, 2026)).toBe(7);
    // 29.12 → 11 + 12 + reduce(2+0+2+7=11) = 34 → 7
    expect(personalYear({ day: 29, month: 12, year: 2001 }, 2027)).toBe(7);
  });
});

describe('совместимость', () => {
  const m1 = calc(21, 3, 1995);
  const m2 = calc(7, 11, 1992);
  const c = calculateCompatibility(m1, m2);

  it('точка совместимости = reduce(E1+E2) — AC из PRD', () => {
    expect(c.base.E).toBe(reduce(m1.base.E + m2.base.E));
  });

  it('композитные базовые и диагональные — reduce сумм', () => {
    expect(c.base.A).toBe(reduce(m1.base.A + m2.base.A));
    expect(c.diagonal.F).toBe(reduce(m1.diagonal.F + m2.diagonal.F));
  });

  it('производные пересчитаны от композитных базовых', () => {
    expect(c.lines.J).toBe(reduce(c.base.A + c.base.E));
    expect(c.lines.M2).toBe(reduce(c.base.D + c.lines.M));
  });

  it('тематические точки — канон Г2', () => {
    expect(c.thematic.relationship).toBe(c.lines.M);
    expect(c.thematic.financial).toBe(c.lines.M2);
    expect(c.thematic.spiritual).toBe(c.lines.J);
    expect(c.thematic.sexual).toBe(reduce(c.lines.M + c.lines.L));
  });

  it('коммутативность: пара (м1,м2) == (м2,м1)', () => {
    expect(calculateCompatibility(m2, m1)).toEqual(c);
  });

  it('пара с собой — валидный детерминированный результат (одинаковые даты допустимы)', () => {
    const self = calculateCompatibility(m1, m1);
    expect(self.base.E).toBe(reduce(m1.base.E * 2));
  });
});

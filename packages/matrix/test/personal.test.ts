import { describe, expect, it } from 'vitest';
import {
  InvalidBirthDateError,
  calculatePersonal,
  flattenPositions,
  type BirthDate,
} from '@taroth/matrix';
import { alesiaCalculate } from './reference/alesia.js';

const TODAY = new Date('2026-06-11T00:00:00Z'); // фиксированное «сегодня» для детерминизма

const calc = (day: number, month: number, year: number) =>
  calculatePersonal({ day, month, year }, TODAY);

describe('эталон, посчитанный вручную: 21.03.1995', () => {
  // A=21; B=3; C=1+9+9+5=24→6; D=r(30)=3; E=r(33)=6
  const m = calc(21, 3, 1995);
  it('базовые точки', () => {
    expect(m.base).toEqual({ A: 21, B: 3, C: 6, D: 3, E: 6 });
  });
  it('диагонали', () => {
    expect(m.diagonal).toEqual({ F: 6, G: 9, H: 9, I: 6 });
  });
  it('линии и вторые точки', () => {
    expect(m.lines).toEqual({ J: 9, K: 9, L: 12, M: 9, J2: 3, K2: 12, L2: 18, M2: 12 });
  });
  it('кармический хвост (D, M2, M)', () => {
    expect(m.karmicTail).toEqual([3, 12, 9]);
  });
});

describe('эталон: 29.12.2001 (двузначный день > 22 — редукция суммой цифр)', () => {
  const m = calc(29, 12, 2001);
  it('A = 2+9 = 11 (а не 29−22=7 — ошибка PRD)', () => {
    expect(m.base.A).toBe(11);
  });
  it('B=12, C=3, D=r(26)=8, E=r(34)=7', () => {
    expect(m.base).toEqual({ A: 11, B: 12, C: 3, D: 8, E: 7 });
  });
});

describe('эталон: 22.11.1999 (граничные значения, редукция не нужна)', () => {
  const m = calc(22, 11, 1999);
  it('A=22 и B=11 остаются как есть', () => {
    expect(m.base.A).toBe(22);
    expect(m.base.B).toBe(11);
  });
  it('C=r(28)=10, D=r(22+11+10=43)=7, E=r(50)=5', () => {
    expect(m.base.C).toBe(10);
    expect(m.base.D).toBe(7);
    expect(m.base.E).toBe(5);
  });
});

describe('эталон: 13.03.1995 (D ровно 22 — граница без редукции; E = 44 → 8)', () => {
  const m = calc(13, 3, 1995);
  it('D=22 не редуцируется (граница диапазона)', () => {
    expect(m.base.D).toBe(22);
  });
  it('E = reduce(44) = 8 — по ошибочному правилу PRD (n−22) было бы 22', () => {
    expect(m.base.E).toBe(8);
  });
  it('производные от граничного D: хвост (22, 7, 3), линии', () => {
    expect(m.karmicTail).toEqual([22, 7, 3]);
    expect(m.lines.J).toBe(21);
    expect(m.lines.K).toBe(11);
    expect(m.lines.L).toBe(14);
  });
});

describe('кросс-проверка с независимой реализацией (Alesia) на сетке дат', () => {
  const dates: BirthDate[] = [];
  for (const year of [1900, 1945, 1979, 1985, 1992, 1999, 2000, 2008, 2015, 2025]) {
    for (const [day, month] of [
      [1, 1],
      [9, 5],
      [13, 10],
      [22, 11],
      [29, 12],
      [31, 12],
      [15, 7],
      [28, 2],
    ] as const) {
      dates.push({ day, month, year });
    }
  }
  // високосный день
  dates.push({ day: 29, month: 2, year: 2000 }, { day: 29, month: 2, year: 1996 });

  it(`все позиции совпадают на ${dates.length} датах`, () => {
    for (const d of dates) {
      const ours = calculatePersonal(d, TODAY);
      const ref = alesiaCalculate(d.day, d.month, d.year);
      const ctx = `${d.day}.${d.month}.${d.year}`;
      expect(ours.base, ctx).toEqual({ A: ref.a, B: ref.b, C: ref.c, D: ref.d, E: ref.e });
      // их h = наш I, их i = наш H
      expect(ours.diagonal, ctx).toEqual({ F: ref.f, G: ref.g, H: ref.i, I: ref.h });
      expect(ours.lines, ctx).toEqual({
        J: ref.s, K: ref.t, L: ref.n, M: ref.j,
        J2: ref.o, K2: ref.p, L2: ref.q, M2: ref.r,
      });
      expect(ours.comfort.U, ctx).toBe(ref.u);
      expect([ours.comfort.F1, ours.comfort.F2], ctx).toEqual([ref.f1, ref.f2]);
      expect([ours.comfort.G1, ours.comfort.G2], ctx).toEqual([ref.g1, ref.g2]);
      // буквенный своп: наш H — их i-серия, наш I — их h-серия
      expect([ours.comfort.H1, ours.comfort.H2], ctx).toEqual([ref.i1, ref.i2]);
      expect([ours.comfort.I1, ours.comfort.I2], ctx).toEqual([ref.h1, ref.h2]);
      expect(ours.purposes, ctx).toEqual({
        sky: ref.sky, earth: ref.earth, personal: ref.pers,
        male: ref.male, female: ref.female, social: ref.social,
        general: ref.general, planetary: ref.planetary,
      });
      const anahata = ours.chakras.find((r) => r.chakra === 'anahata')!;
      expect([anahata.physics, anahata.energy], ctx).toEqual([
        ref.chakraAnahPhysics,
        ref.chakraAnahEnergy,
      ]);
    }
  });
});

describe('инварианты', () => {
  it('детерминизм: одинаковая дата — одинаковый результат (PRD AC)', () => {
    expect(calc(7, 7, 1977)).toEqual(calc(7, 7, 1977));
  });

  it('все позиции в диапазоне 1..22 на широкой выборке', () => {
    for (let year = 1900; year <= 2025; year += 3) {
      for (const [day, month] of [[1, 1], [29, 12], [22, 6], [17, 9]] as const) {
        const flat = flattenPositions(calculatePersonal({ day, month, year }, TODAY));
        for (const [pos, v] of Object.entries(flat)) {
          expect(Number.isInteger(v), `${pos} @ ${day}.${month}.${year}`).toBe(true);
          expect(v, `${pos} @ ${day}.${month}.${year}`).toBeGreaterThanOrEqual(1);
          expect(v, `${pos} @ ${day}.${month}.${year}`).toBeLessThanOrEqual(22);
        }
      }
    }
  });

  it('чакры: 7 строк + итог', () => {
    const m = calc(21, 3, 1995);
    expect(m.chakras).toHaveLength(8);
    expect(m.chakras.at(-1)!.chakra).toBe('total');
  });
});

describe('негативные кейсы: невалидные даты', () => {
  it.each([
    [31, 2, 2001, 'несуществующий день февраля'],
    [29, 2, 2023, '29 февраля невисокосного года'],
    [0, 1, 2000, 'нулевой день'],
    [1, 13, 2000, 'месяц 13'],
    [15, 0, 2000, 'месяц 0'],
    [1, 1, 1899, 'раньше 1900'],
    [12, 6, 2026, 'будущее (сегодня 11.06.2026)'],
    [1.5, 1, 2000, 'дробный день'],
  ])('%s.%s.%s — %s', (day, month, year) => {
    expect(() => calc(day as number, month as number, year as number)).toThrowError(
      InvalidBirthDateError,
    );
  });

  it('сегодняшняя дата — валидна (граница)', () => {
    expect(() => calc(11, 6, 2026)).not.toThrow();
  });
});

/**
 * Личная матрица (algorithm.md §3–7).
 * Чистая детерминированная функция; контракт зафиксирован snapshot-тестами
 * и кросс-проверкой с независимой реализацией (test/reference).
 */
import { digitSum, reduce, type Arcana } from './reduce.js';
import { assertValidBirthDate, type BirthDate } from './validate.js';

export interface BasePoints {
  A: Arcana; // Личность (день)
  B: Arcana; // Род мужской (месяц)
  C: Arcana; // Род женский (год)
  D: Arcana; // Зона комфорта / кошелёк рода
  E: Arcana; // Центр — точка Миссии
}

export interface DiagonalPoints {
  F: Arcana; // Небо (A+B)
  G: Arcana; // Земля (B+C)
  H: Arcana; // Слияние неба и земли (C+D)
  I: Arcana; // Высшее Я (D+A)
}

export interface LinePoints {
  J: Arcana; // линия Неба (A+E)
  K: Arcana; // линия Мужского (B+E)
  L: Arcana; // линия Женского (C+E)
  M: Arcana; // линия Земли (D+E) — «вход в отношения»
  J2: Arcana; // A+J
  K2: Arcana; // B+K
  L2: Arcana; // C+L
  M2: Arcana; // D+M — «вход в деньги»
}

export interface ComfortPoints {
  U: Arcana; // центр диагоналей (F+G+H+I)
  F1: Arcana;
  F2: Arcana;
  G1: Arcana;
  G2: Arcana;
  H1: Arcana;
  H2: Arcana;
  I1: Arcana;
  I2: Arcana;
}

export interface Purposes {
  sky: Arcana; // Небо (B+D)
  earth: Arcana; // Земля (A+C)
  personal: Arcana; // личное (до 40 лет)
  male: Arcana; // мужское (F+H)
  female: Arcana; // женское (G+I)
  social: Arcana; // социальное (40–60)
  general: Arcana; // общее (после 60)
  planetary: Arcana; // планетарное
}

export type ChakraName =
  | 'sahasrara'
  | 'ajna'
  | 'vishuddha'
  | 'anahata'
  | 'manipura'
  | 'svadhisthana'
  | 'muladhara';

export interface ChakraRow {
  chakra: ChakraName | 'total';
  physics: Arcana;
  energy: Arcana;
  emotions: Arcana;
}

export interface PersonalMatrix {
  birthDate: BirthDate;
  base: BasePoints;
  diagonal: DiagonalPoints;
  lines: LinePoints;
  comfort: ComfortPoints;
  /** Кармический хвост: (D, M2, M) — algorithm.md §5 */
  karmicTail: [Arcana, Arcana, Arcana];
  purposes: Purposes;
  chakras: ChakraRow[];
}

export function calculatePersonal(date: BirthDate, today: Date = new Date()): PersonalMatrix {
  assertValidBirthDate(date, today);

  const A = reduce(date.day);
  const B = reduce(date.month);
  const C = reduce(digitSum(date.year));
  const D = reduce(A + B + C);
  const E = reduce(A + B + C + D);
  const base: BasePoints = { A, B, C, D, E };

  const F = reduce(A + B);
  const G = reduce(B + C);
  const H = reduce(C + D);
  const I = reduce(D + A);
  const diagonal: DiagonalPoints = { F, G, H, I };

  const J = reduce(A + E);
  const K = reduce(B + E);
  const L = reduce(C + E);
  const M = reduce(D + E);
  const lines: LinePoints = {
    J,
    K,
    L,
    M,
    J2: reduce(A + J),
    K2: reduce(B + K),
    L2: reduce(C + L),
    M2: reduce(D + M),
  };

  const U = reduce(F + G + H + I);
  const F2 = reduce(F + U);
  const G2 = reduce(G + U);
  const H2 = reduce(H + U);
  const I2 = reduce(I + U);
  const comfort: ComfortPoints = {
    U,
    F2,
    F1: reduce(F + F2),
    G2,
    G1: reduce(G + G2),
    H2,
    H1: reduce(H + H2),
    I2,
    I1: reduce(I + I2),
  };

  const karmicTail: [Arcana, Arcana, Arcana] = [D, lines.M2, M];

  const sky = reduce(B + D);
  const earth = reduce(A + C);
  const personal = reduce(sky + earth);
  const male = reduce(F + H);
  const female = reduce(G + I);
  const social = reduce(male + female);
  const general = reduce(personal + social);
  const purposes: Purposes = {
    sky,
    earth,
    personal,
    male,
    female,
    social,
    general,
    planetary: reduce(social + general),
  };

  const chakras = buildChakras(base, lines);

  return { birthDate: date, base, diagonal, lines, comfort, karmicTail, purposes, chakras };
}

function buildChakras(base: BasePoints, lines: LinePoints): ChakraRow[] {
  const { A, B, C, D, E } = base;
  const { J, K, L, M, J2, K2 } = lines;
  const rows: ChakraRow[] = [
    { chakra: 'sahasrara', physics: A, energy: B, emotions: reduce(A + B) },
    { chakra: 'ajna', physics: J2, energy: K2, emotions: reduce(J2 + K2) },
    { chakra: 'vishuddha', physics: J, energy: K, emotions: reduce(J + K) },
    {
      chakra: 'anahata',
      physics: reduce(J + E),
      energy: reduce(K + E),
      emotions: reduce(reduce(J + E) + reduce(K + E)),
    },
    { chakra: 'manipura', physics: E, energy: E, emotions: reduce(E + E) },
    { chakra: 'svadhisthana', physics: M, energy: L, emotions: reduce(M + L) },
    { chakra: 'muladhara', physics: C, energy: D, emotions: reduce(C + D) },
  ];
  const total: ChakraRow = {
    chakra: 'total',
    physics: reduce(rows.reduce((s, r) => s + r.physics, 0)),
    energy: reduce(rows.reduce((s, r) => s + r.energy, 0)),
    emotions: reduce(rows.reduce((s, r) => s + r.emotions, 0)),
  };
  return [...rows, total];
}

/** Плоское представление всех позиций — для Matrix.positions (JSON) и рендера. */
export function flattenPositions(m: PersonalMatrix): Record<string, Arcana> {
  return {
    ...m.base,
    ...m.diagonal,
    ...m.lines,
    ...m.comfort,
    tail1: m.karmicTail[0],
    tail2: m.karmicTail[1],
    tail3: m.karmicTail[2],
  };
}

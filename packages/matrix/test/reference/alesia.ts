/**
 * Независимая референсная реализация для кросс-проверки ядра.
 * Семантический порт формул из github.com/Alesia-15/DestinyMatrix (src/code.js) —
 * написан с нуля по формулам (код источника без лицензии не копируется).
 *
 * Отличия нотации источника от нашей (algorithm.md):
 *   их h = D+A = наш I;  их i = C+D = наш H;
 *   их s = A+E = наш J;  их t = B+E = наш K;  их n = C+E = наш L;  их j = D+E = наш M;
 *   их o/p/q/r = наши J2/K2/L2/M2.
 */

/** их reduceNumber: ОДИН проход суммы цифр, только если > 22 */
function red(n: number): number {
  if (n <= 22) return n;
  let v = n;
  let s = 0;
  while (v > 0) {
    s += v % 10;
    v = Math.trunc(v / 10);
  }
  return s;
}

function yearPoint(year: number): number {
  let y = 0;
  let v = year;
  while (v > 0) {
    y += v % 10;
    v = Math.trunc(v / 10);
  }
  return red(y);
}

export interface AlesiaResult {
  a: number; b: number; c: number; d: number; e: number;
  f: number; g: number; h: number; i: number; // ИХ буквы: h=D+A, i=C+D
  s: number; t: number; n: number; j: number; // наши J K L M
  o: number; p: number; q: number; r: number; // наши J2 K2 L2 M2
  u: number;
  f1: number; f2: number; g1: number; g2: number;
  h1: number; h2: number; i1: number; i2: number; // на ИХ буквах
  sky: number; earth: number; pers: number;
  male: number; female: number; social: number; general: number; planetary: number;
  chakraAnahPhysics: number; chakraAnahEnergy: number;
}

export function alesiaCalculate(day: number, month: number, year: number): AlesiaResult {
  const a = red(day);
  const b = month; // источник месяц не редуцирует (1–12 ≤ 22)
  const c = yearPoint(year);
  const d = red(a + b + c);
  const e = red(a + b + c + d);
  const f = red(a + b);
  const g = red(b + c);
  const h = red(d + a);
  const i = red(c + d);
  const j = red(d + e);
  const n = red(c + e);
  const q = red(n + c);
  const r = red(j + d);
  const s = red(a + e);
  const t = red(b + e);
  const o = red(a + s);
  const p = red(b + t);
  const u = red(f + g + h + i);
  const w = red(s + e);
  const x = red(t + e);
  const f2 = red(f + u);
  const f1 = red(f + f2);
  const g2 = red(g + u);
  const g1 = red(g + g2);
  const i2 = red(i + u);
  const i1 = red(i + i2);
  const h2 = red(h + u);
  const h1 = red(h + h2);
  const sky = red(b + d);
  const earth = red(a + c);
  const pers = red(sky + earth);
  const female = red(g + h); // их h = наш I
  const male = red(f + i); // их i = наш H
  const social = red(female + male);
  const general = red(pers + social);
  const planetary = red(social + general);
  return {
    a, b, c, d, e, f, g, h, i, s, t, n, j, o, p, q, r, u,
    f1, f2, g1, g2, h1, h2, i1, i2,
    sky, earth, pers, male, female, social, general, planetary,
    chakraAnahPhysics: w,
    chakraAnahEnergy: x,
  };
}

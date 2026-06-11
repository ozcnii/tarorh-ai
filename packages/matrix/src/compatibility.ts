/**
 * Совместимость двух людей (algorithm.md §9):
 * композитные базовые/диагональные точки = reduce суммы соответствующих точек,
 * производные пересчитываются от композитных базовых; тематические точки —
 * канон проекта (decisions Г2).
 */
import { reduce, type Arcana } from './reduce.js';
import type { BasePoints, DiagonalPoints, LinePoints, PersonalMatrix } from './personal.js';

export interface ThematicPoints {
  /** точка отношений пары = M композита */
  relationship: Arcana;
  /** финансовая совместимость = вход в деньги композита (M2) */
  financial: Arcana;
  /** духовная совместимость = линия Неба композита (J) */
  spiritual: Arcana;
  /** сексуальная совместимость = Свадхистхана композита (M+L) */
  sexual: Arcana;
}

export interface CompatibilityMatrix {
  base: BasePoints;
  diagonal: DiagonalPoints;
  lines: LinePoints;
  karmicTail: [Arcana, Arcana, Arcana];
  thematic: ThematicPoints;
}

export function calculateCompatibility(
  p1: PersonalMatrix,
  p2: PersonalMatrix,
): CompatibilityMatrix {
  const base: BasePoints = {
    A: reduce(p1.base.A + p2.base.A),
    B: reduce(p1.base.B + p2.base.B),
    C: reduce(p1.base.C + p2.base.C),
    D: reduce(p1.base.D + p2.base.D),
    E: reduce(p1.base.E + p2.base.E), // «точка совместимости» из PRD
  };
  const diagonal: DiagonalPoints = {
    F: reduce(p1.diagonal.F + p2.diagonal.F),
    G: reduce(p1.diagonal.G + p2.diagonal.G),
    H: reduce(p1.diagonal.H + p2.diagonal.H),
    I: reduce(p1.diagonal.I + p2.diagonal.I),
  };

  const { A, B, C, D, E } = base;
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

  return {
    base,
    diagonal,
    lines,
    karmicTail: [D, lines.M2, M],
    thematic: {
      relationship: M,
      financial: lines.M2,
      spiritual: J,
      sexual: reduce(M + L),
    },
  };
}

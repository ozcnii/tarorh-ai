// @taroth/matrix — ядро расчёта Матрицы Судьбы (algorithm.md — канон).
export { digitSum, reduce } from './reduce.js';
export type { Arcana } from './reduce.js';
export { InvalidBirthDateError, assertValidBirthDate } from './validate.js';
export type { BirthDate } from './validate.js';
export { calculatePersonal, flattenPositions } from './personal.js';
export type {
  BasePoints,
  ChakraName,
  ChakraRow,
  ComfortPoints,
  DiagonalPoints,
  LinePoints,
  PersonalMatrix,
  Purposes,
} from './personal.js';
export { ageAt, ageRing, arcanaAtAge, personalYear } from './age.js';
export type { AgePoint } from './age.js';
export { calculateCompatibility } from './compatibility.js';
export type { CompatibilityMatrix, ThematicPoints } from './compatibility.js';

export const PACKAGE_NAME = '@taroth/matrix' as const;

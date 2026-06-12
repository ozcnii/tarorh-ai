/** Утверждённый список контент-позиций (decisions §3.1) — единый для core и импортёра db. */
export const CONTENT_POSITIONS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'M2', 'tail', 'energy',
] as const;
export type ContentPosition = (typeof CONTENT_POSITIONS)[number];

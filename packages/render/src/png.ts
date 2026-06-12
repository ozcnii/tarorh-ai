/** PNG из SVG через sharp (system-design: render-png в worker). */
import sharp from 'sharp';
import type { PersonalMatrix } from '@taroth/matrix';
import { buildMatrixCardSvg, type CardOptions } from './card-svg.js';

export async function renderMatrixCardPng(
  matrix: PersonalMatrix,
  opts: CardOptions,
): Promise<Buffer> {
  const svg = buildMatrixCardSvg(matrix, opts);
  // без density: дефолтные 72 DPI дают пиксели 1:1 к width/height из SVG
  return sharp(Buffer.from(svg)).png().toBuffer();
}

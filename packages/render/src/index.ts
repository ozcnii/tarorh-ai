// @taroth/render — генерация PNG-карточек (sharp + SVG-билдер).
export { escapeXml } from './escape.js';
export { buildMatrixCardSvg } from './card-svg.js';
export type { CardOptions } from './card-svg.js';
export { renderMatrixCardPng } from './png.js';

export const PACKAGE_NAME = '@taroth/render' as const;

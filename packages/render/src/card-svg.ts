/**
 * SVG шеринг-карточки матрицы (утверждённый макет docs/mockups/matrix-card.svg).
 * Все пользовательские данные проходят escapeXml; геометрия — код, не шаблон-файл.
 * Форматы: square 1080×1080 (посты) и story 1080×1920 (PRD §3.2.2).
 */
import type { PersonalMatrix } from '@taroth/matrix';
import { escapeXml } from './escape.js';

export interface CardOptions {
  /** имя на карточке (опционально) */
  name?: string | undefined;
  /** username бота для брендинга (decisions В4), без @ */
  botName: string;
  format: 'square' | 'story';
}

const fmt2 = (n: number) => String(n).padStart(2, '0');

export function buildMatrixCardSvg(matrix: PersonalMatrix, opts: CardOptions): string {
  const W = 1080;
  const H = opts.format === 'story' ? 1920 : 1080;
  // центр звезды: в story-формате звезда по центру, шапка/подвал дальше
  const cx = 540;
  const cy = opts.format === 'story' ? 960 : 590;
  const R = 350;
  const D = Math.round(R * Math.SQRT1_2); // 247.5 → 247

  const { base, diagonal, lines, karmicTail, birthDate } = matrix;
  // ВАЖНО: trim/slice/upperCase — ДО escape, иначе режем/ломаем XML-сущности
  // (toUpperCase превращал &amp; в &AMP; — невалидный XML, рендер падал; review 04)
  const safeName = escapeXml((opts.name ?? '').trim().slice(0, 50).toUpperCase());
  const dateStr = `${fmt2(birthDate.day)}.${fmt2(birthDate.month)}.${birthDate.year}`;
  const brand = escapeXml(`@${opts.botName}`);

  // координаты позиций
  const A = { x: cx - R, y: cy };
  const B = { x: cx, y: cy - R };
  const C = { x: cx + R, y: cy };
  const Dp = { x: cx, y: cy + R };
  const F = { x: cx - D, y: cy - D };
  const G = { x: cx + D, y: cy - D };
  const Hp = { x: cx + D, y: cy + D };
  const I = { x: cx - D, y: cy + D };

  const titleY = opts.format === 'story' ? 300 : 86;
  const nameY = opts.format === 'story' ? 380 : 158;
  const dateY = opts.format === 'story' ? H - 220 : 1040;
  const teaserY = opts.format === 'story' ? H - 180 : 1068;
  const brandY = opts.format === 'story' ? H - 90 : 1052;

  const circle = (
    x: number,
    y: number,
    r: number,
    value: number,
    cls: 'main' | 'diag' | 'line' | 'small',
  ) => {
    const styles = {
      main: { fill: '#241338', stroke: 'url(#gold)', sw: 3, fs: 34, tc: '#f6e7b4', glow: true },
      diag: { fill: '#1c1438', stroke: '#a06ef7', sw: 2, fs: 27, tc: '#d8c2ff', glow: false },
      line: { fill: '#171029', stroke: '#caa64f', sw: 1.8, fs: 22, tc: '#eeda9f', glow: false },
      small: { fill: '#171029', stroke: '#caa64f', sw: 1.6, fs: 19, tc: '#eeda9f', glow: false },
    }[cls];
    const dy = Math.round(r * 0.34);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${styles.fill}" stroke="${styles.stroke}" stroke-width="${styles.sw}"${styles.glow ? ' filter="url(#glow)"' : ''}/>
<text x="${x}" y="${y + dy}" text-anchor="middle" font-family="Georgia, serif" font-size="${styles.fs}" font-weight="bold" fill="${styles.tc}">${value}</text>`;
  };

  // точки на лучах: J2 ближе к краю (0.74R), J — середина (0.52R)
  const ray = (
    px: number,
    py: number,
    outerVal: number,
    midVal: number,
  ): string => {
    const at = (t: number) => ({ x: Math.round(cx + (px - cx) * t), y: Math.round(cy + (py - cy) * t) });
    const o = at(0.74);
    const m = at(0.52);
    return circle(o.x, o.y, 19, outerVal, 'small') + circle(m.x, m.y, 23, midVal, 'line');
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<radialGradient id="bg" cx="50%" cy="45%" r="75%">
<stop offset="0%" stop-color="#1b1233"/><stop offset="60%" stop-color="#120c24"/><stop offset="100%" stop-color="#0a0716"/>
</radialGradient>
<linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#f3d98e"/><stop offset="50%" stop-color="#d9ad55"/><stop offset="100%" stop-color="#b98a35"/>
</linearGradient>
<linearGradient id="violet" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#b888ff"/><stop offset="100%" stop-color="#7d4fd3"/>
</linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
<feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<g fill="#e9d8a6" opacity="0.5">
<circle cx="120" cy="${titleY + 60}" r="1.6"/><circle cx="980" cy="${titleY + 30}" r="1.2"/><circle cx="930" cy="${cy - 280}" r="1.8"/>
<circle cx="90" cy="${cy - 70}" r="1.3"/><circle cx="1010" cy="${cy + 50}" r="1.5"/><circle cx="150" cy="${cy + 290}" r="1.4"/>
</g>
<text x="540" y="${titleY}" text-anchor="middle" font-family="Georgia, serif" font-size="26" letter-spacing="12" fill="#9f7fe0">МАТРИЦА СУДЬБЫ</text>
${safeName ? `<text x="540" y="${nameY}" text-anchor="middle" font-family="Georgia, serif" font-size="56" font-weight="bold" letter-spacing="6" fill="url(#gold)" filter="url(#glow)">${safeName}</text>` : ''}
<circle cx="${cx}" cy="${cy}" r="${R + 22}" fill="none" stroke="#d9ad55" stroke-opacity="0.28" stroke-width="1.4" stroke-dasharray="3 7"/>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#d9ad55" stroke-opacity="0.45" stroke-width="1.6"/>
<g stroke="#e3c272" stroke-opacity="0.30" stroke-width="1.4">
<line x1="${A.x}" y1="${A.y}" x2="${cx}" y2="${cy}"/><line x1="${C.x}" y1="${C.y}" x2="${cx}" y2="${cy}"/>
<line x1="${B.x}" y1="${B.y}" x2="${cx}" y2="${cy}"/><line x1="${Dp.x}" y1="${Dp.y}" x2="${cx}" y2="${cy}"/>
</g>
<g stroke="#a888e0" stroke-opacity="0.30" stroke-width="1.2">
<line x1="${F.x}" y1="${F.y}" x2="${cx}" y2="${cy}"/><line x1="${G.x}" y1="${G.y}" x2="${cx}" y2="${cy}"/>
<line x1="${Hp.x}" y1="${Hp.y}" x2="${cx}" y2="${cy}"/><line x1="${I.x}" y1="${I.y}" x2="${cx}" y2="${cy}"/>
</g>
<polygon points="${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y} ${Dp.x},${Dp.y}" fill="none" stroke="url(#gold)" stroke-width="2.6" filter="url(#glow)"/>
<polygon points="${F.x},${F.y} ${G.x},${G.y} ${Hp.x},${Hp.y} ${I.x},${I.y}" fill="none" stroke="url(#violet)" stroke-width="2.2" filter="url(#glow)"/>
${circle(F.x, F.y, 29, diagonal.F, 'diag')}
${circle(G.x, G.y, 29, diagonal.G, 'diag')}
${circle(Hp.x, Hp.y, 29, diagonal.H, 'diag')}
${circle(I.x, I.y, 29, diagonal.I, 'diag')}
${ray(A.x, A.y, lines.J2, lines.J)}
${ray(B.x, B.y, lines.K2, lines.K)}
${ray(C.x, C.y, lines.L2, lines.L)}
${ray(Dp.x, Dp.y, lines.M2, lines.M)}
${circle(A.x, A.y, 38, base.A, 'main')}
${circle(B.x, B.y, 38, base.B, 'main')}
${circle(C.x, C.y, 38, base.C, 'main')}
${circle(Dp.x, Dp.y, 38, base.D, 'main')}
<circle cx="${cx}" cy="${cy}" r="58" fill="#2a1746" stroke="url(#gold)" stroke-width="3.4" filter="url(#glow)"/>
<circle cx="${cx}" cy="${cy}" r="47" fill="none" stroke="#a06ef7" stroke-width="1.6" stroke-opacity="0.8"/>
<text x="${cx}" y="${cy + 20}" text-anchor="middle" font-family="Georgia, serif" font-size="52" font-weight="bold" fill="#f6e7b4">${base.E}</text>
<g font-family="Georgia, serif" font-size="19" fill="#9f7fe0" text-anchor="middle" letter-spacing="2">
<text x="${A.x}" y="${A.y + 70}">ЛИЧНОСТЬ</text>
<text x="${B.x}" y="${B.y - 34}">РОД</text>
<text x="${C.x}" y="${C.y + 70}">ПРЕДКИ</text>
<text x="${Dp.x}" y="${Dp.y + 56}">КОШЕЛЁК РОДА</text>
</g>
<text x="540" y="${dateY}" text-anchor="middle" font-family="Georgia, serif" font-size="30" letter-spacing="5" fill="url(#gold)">${dateStr}</text>
<text x="540" y="${teaserY}" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="#8f7bb8">личность ${base.A} · миссия ${base.E} · деньги ${lines.M2} · любовь ${lines.M} · хвост ${karmicTail.join('-')}</text>
<text x="1042" y="${brandY}" text-anchor="end" font-family="Georgia, serif" font-size="22" fill="#d9ad55" opacity="0.9">✦ ${brand}</text>
</svg>`;
}

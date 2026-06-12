/**
 * Текстовая карточка результата для чата (тёплый тон — PRD §6.1).
 * Полные описания арканов — фича 05, картинка — фича 04.
 */
import type { BirthDate, PersonalMatrix } from '@taroth/matrix';

const fmtDate = (d: BirthDate) =>
  `${String(d.day).padStart(2, '0')}.${String(d.month).padStart(2, '0')}.${d.year}`;

export function formatPersonalResult(m: PersonalMatrix): string {
  const { base, lines, karmicTail } = m;
  return [
    `✨ Твоя матрица на ${fmtDate(m.birthDate)} готова!`,
    '',
    `🌟 Личность: аркан ${base.A}`,
    `🎯 Точка Миссии: аркан ${base.E}`,
    `💰 Кошелёк рода: аркан ${base.D}`,
    `❤️ Вход в отношения: аркан ${lines.M}`,
    `💎 Вход в деньги: аркан ${lines.M2}`,
    `🌀 Кармический хвост: ${karmicTail.join(' – ')}`,
    '',
    'Пришли другую дату — пересчитаю 💫',
  ].join('\n');
}

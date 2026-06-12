/**
 * Парсер даты рождения из свободного текста (PRD AC):
 * `21.03.1995`, `21/03/1995`, `21-03-1995`, «21 марта 1995».
 * Только извлечение чисел — границы (1900..сегодня, дни месяца)
 * проверяет единая доменная валидация ядра (InvalidBirthDateError).
 */
import type { BirthDate } from '@taroth/matrix';

const MONTHS: Record<string, number> = {
  янвaря: 1, // на случай латинской «a» из копипасты
  января: 1,
  февраля: 2,
  марта: 3,
  апреля: 4,
  мая: 5,
  июня: 6,
  июля: 7,
  августа: 8,
  сентября: 9,
  октября: 10,
  ноября: 11,
  декабря: 12,
};

const NUMERIC = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/;
const VERBAL = /^(\d{1,2})\s+([а-яa-яё]+)\s+(\d{4})(?:\s*г(?:\.|ода?)?)?$/i;

/** null — текст не похож на дату (не путать с невалидной датой). */
export function parseBirthDateInput(text: string): BirthDate | null {
  const t = text.trim().toLowerCase();

  const num = NUMERIC.exec(t);
  if (num) {
    return { day: Number(num[1]), month: Number(num[2]), year: Number(num[3]) };
  }

  const verbal = VERBAL.exec(t);
  if (verbal) {
    const month = MONTHS[verbal[2]!];
    if (!month) return null;
    return { day: Number(verbal[1]), month, year: Number(verbal[3]) };
  }

  return null;
}

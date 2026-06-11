/** Доменная валидация даты рождения (PRD AC: 1900-01-01 ≤ дата ≤ сегодня). */

export interface BirthDate {
  day: number;
  month: number;
  year: number;
}

export class InvalidBirthDateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidBirthDateError';
  }
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `today` инъектируется для детерминизма тестов. */
export function assertValidBirthDate(d: BirthDate, today: Date = new Date()): void {
  const { day, month, year } = d;
  if (![day, month, year].every(Number.isInteger)) {
    throw new InvalidBirthDateError('день, месяц и год должны быть целыми числами');
  }
  if (year < 1900) {
    throw new InvalidBirthDateError(`год ${year} вне диапазона: даты раньше 1900-01-01 не поддерживаются`);
  }
  if (month < 1 || month > 12) {
    throw new InvalidBirthDateError(`месяц ${month} вне диапазона 1–12`);
  }
  const dim = daysInMonth(year, month);
  if (day < 1 || day > dim) {
    throw new InvalidBirthDateError(`день ${day} вне диапазона 1–${dim} для ${month}.${year}`);
  }
  const birthUtc = Date.UTC(year, month - 1, day);
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  if (birthUtc > todayUtc) {
    throw new InvalidBirthDateError('дата рождения не может быть в будущем');
  }
}

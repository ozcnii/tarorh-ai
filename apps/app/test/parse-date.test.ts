import { describe, expect, it } from 'vitest';
import { parseBirthDateInput } from '../src/bot/parse-date.js';

describe('parseBirthDateInput: позитивные форматы (PRD AC)', () => {
  it.each([
    ['21.03.1995', { day: 21, month: 3, year: 1995 }],
    ['21/03/1995', { day: 21, month: 3, year: 1995 }],
    ['21-03-1995', { day: 21, month: 3, year: 1995 }],
    ['1.1.2001', { day: 1, month: 1, year: 2001 }],
    ['21 марта 1995', { day: 21, month: 3, year: 1995 }],
    ['21 Марта 1995', { day: 21, month: 3, year: 1995 }],
    ['1 января 2001', { day: 1, month: 1, year: 2001 }],
    ['1 января 2001 г.', { day: 1, month: 1, year: 2001 }],
    ['  29 февраля 2000  ', { day: 29, month: 2, year: 2000 }],
  ])('%s', (input, expected) => {
    expect(parseBirthDateInput(input)).toEqual(expected);
  });
});

describe('parseBirthDateInput: не-даты → null (негатив)', () => {
  it.each([
    'привет',
    '21 котября 1995', // несуществующий месяц
    '21.03', // нет года
    '21.03.95', // двузначный год не принимаем (неоднозначно)
    '2103.1995',
    '',
    '21 марта', // нет года
    'ref_42',
  ])('%j', (input) => {
    expect(parseBirthDateInput(input)).toBeNull();
  });

  it('числа вне диапазона парсятся (границы проверяет ядро, не парсер)', () => {
    expect(parseBirthDateInput('32.13.2000')).toEqual({ day: 32, month: 13, year: 2000 });
  });
});

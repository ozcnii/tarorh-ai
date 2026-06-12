import { describe, expect, it } from 'vitest';
import { TELEGRAM_MESSAGE_LIMIT, splitMessage } from '../src/bot/split-message.js';

describe('splitMessage (лимит Telegram 4096)', () => {
  it('короткий текст — один кусок без изменений', () => {
    expect(splitMessage('привет\nмир')).toEqual(['привет\nмир']);
  });

  it('длинный текст режется по границам строк, ни один кусок не превышает лимит', () => {
    const paragraphs = Array.from({ length: 12 }, (_, i) => `Абзац ${i}: ${'т'.repeat(800)}`);
    const text = paragraphs.join('\n');
    const chunks = splitMessage(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    // ничего не потеряли (с точностью до схлопнутых разделителей)
    expect(chunks.join('\n').replace(/\n+/g, '\n')).toBe(text.replace(/\n+/g, '\n'));
    // абзацы не разорваны посередине
    expect(chunks[0]).toMatch(/^Абзац 0/);
    expect(chunks[1]).toMatch(/^Абзац \d+:/);
  });

  it('монолитный абзац длиннее лимита — твёрдая нарезка', () => {
    const chunks = splitMessage('х'.repeat(10_000));
    expect(chunks.length).toBe(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
    expect(chunks.join('')).toBe('х'.repeat(10_000));
  });

  it('реалистичный free-разбор после редактуры (4×2100 симв.) — больше одного сообщения', () => {
    const summary = ['🌟 Заголовок', 'т'.repeat(2100), '', '🎯', 'т'.repeat(2100), '', '❤️', 'т'.repeat(2100), '', '💎', 'т'.repeat(2100)].join('\n');
    const chunks = splitMessage(summary);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(TELEGRAM_MESSAGE_LIMIT);
  });
});

describe('суррогатные пары (эмодзи) на границе нарезки', () => {
  it('эмодзи не разрывается пополам', () => {
    const limit = 10;
    const text = 'абвгдежзи💜остаток'; // 💜 начинается на позиции 9, пара занимает 9-10
    const chunks = splitMessage(text, limit);
    for (const c of chunks) {
      expect(c).not.toMatch(/[\ud800-\udbff]$/); // нет одинокого high surrogate в конце
      expect(c).not.toMatch(/^[\udc00-\udfff]/); // и low в начале
    }
    expect(chunks.join('')).toBe(text);
  });
});

/**
 * Контент: полнота файлов партии 1, сборка free-разбора (PRD AC ≥ 500 символов),
 * негативы. Тесты читают РЕАЛЬНЫЕ файлы content/arcana — контент и есть контракт.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculatePersonal } from '@taroth/matrix';
import { ContentService, MissingContentError, type ContentStore } from '@taroth/core';

const CONTENT_DIR = fileURLToPath(new URL('../../../content/arcana', import.meta.url));
const TODAY = new Date('2026-06-12T00:00:00Z');

interface FileShape {
  position: string;
  texts: Record<string, string>;
}

const files = readdirSync(CONTENT_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({
    name: f,
    data: JSON.parse(readFileSync(path.join(CONTENT_DIR, f), 'utf8')) as FileShape,
  }));

/** стор поверх реальных файлов — без БД */
function fileStore(): ContentStore {
  const map = new Map<string, string>();
  for (const { data } of files) {
    for (const [n, text] of Object.entries(data.texts)) map.set(`${n}:${data.position}`, text);
  }
  return {
    async findText(arcana, position) {
      return map.get(`${arcana}:${position}`) ?? null;
    },
  };
}

describe('файлы контента (партия 1: A, E, M, M2)', () => {
  it('присутствуют обязательные позиции free-разбора', () => {
    const positions = files.map((f) => f.data.position).sort();
    for (const required of ['A', 'E', 'M', 'M2']) expect(positions).toContain(required);
  });

  it.each(files.map((f) => [f.name, f.data] as const))(
    '%s: все 22 аркана, каждый текст ≥ 300 символов',
    (_name, data) => {
      for (let n = 1; n <= 22; n++) {
        const text = data.texts[String(n)];
        expect(text, `аркан ${n}`).toBeTruthy();
        expect(text!.trim().length, `аркан ${n}`).toBeGreaterThanOrEqual(300);
      }
    },
  );
});

describe('ContentService.buildFreeSummary', () => {
  const service = new ContentService(fileStore());

  it.each([
    [21, 3, 1995],
    [13, 3, 1995], // граничная: D=22, E=8
    [29, 12, 2001],
    [1, 1, 1900],
  ])('дата %s.%s.%s → связный текст ≥ 500 символов (PRD AC)', async (d, m, y) => {
    const matrix = calculatePersonal({ day: d, month: m, year: y }, TODAY);
    const summary = await service.buildFreeSummary(matrix);
    expect(summary.length).toBeGreaterThanOrEqual(500);
    expect(summary).toContain('характер');
    expect(summary).toContain('миссия');
    expect(summary).toContain(`аркан ${matrix.base.E}`);
  });

  it('перебор всех 22 арканов по каждой free-позиции — ни одной дыры', async () => {
    for (let n = 1; n <= 22; n++) {
      for (const pos of ['A', 'E', 'M', 'M2'] as const) {
        await expect(service.getText(n, pos)).resolves.toBeTruthy();
      }
    }
  });

  it('негатив: отсутствующая запись → MissingContentError с координатами', async () => {
    const empty = new ContentService({ findText: async () => null });
    await expect(empty.getText(5, 'A')).rejects.toThrowError(MissingContentError);
    await expect(empty.getText(5, 'A')).rejects.toThrowError(/аркан 5.*позиция A/);
    const matrix = calculatePersonal({ day: 21, month: 3, year: 1995 }, TODAY);
    await expect(empty.buildFreeSummary(matrix)).rejects.toThrowError(MissingContentError);
  });
});

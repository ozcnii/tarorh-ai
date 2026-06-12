/**
 * Контент: описания арканов по позициям (system-design §4.2 content,
 * decisions §3.1: 16 позиций × 22 аркана) и сборка бесплатного сводного
 * разбора без LLM (PRD сценарий 1, AC: ≥ 500 символов).
 */
import type { PersonalMatrix } from '@taroth/matrix';
import { CONTENT_POSITIONS, type ContentPosition } from '@taroth/shared';

export { CONTENT_POSITIONS };
export type { ContentPosition };

/** Порт хранилища контента (Prisma-адаптер; in-memory в тестах). */
export interface ContentStore {
  findText(arcanaNumber: number, position: string): Promise<string | null>;
}

export class MissingContentError extends Error {
  constructor(arcanaNumber: number, position: string) {
    super(`Нет описания: аркан ${arcanaNumber}, позиция ${position}`);
    this.name = 'MissingContentError';
  }
}

export class ContentService {
  constructor(private readonly store: ContentStore) {}

  /** Текст позиции; отсутствие — типизированная ошибка (алерт, не пустой текст юзеру). */
  async getText(arcanaNumber: number, position: ContentPosition): Promise<string> {
    const text = await this.store.findText(arcanaNumber, position);
    if (!text) throw new MissingContentError(arcanaNumber, position);
    return text;
  }

  /**
   * Бесплатный сводный разбор (характер/миссия/любовь/деньги) — шаблонная
   * сборка из базы, без LLM. Гарантия PRD AC ≥ 500 символов обеспечивается
   * объёмом текстов базы (~100+ слов каждый) и проверяется тестом.
   */
  async buildFreeSummary(matrix: PersonalMatrix): Promise<string> {
    const [a, e, m, m2] = await Promise.all([
      this.getText(matrix.base.A, 'A'),
      this.getText(matrix.base.E, 'E'),
      this.getText(matrix.lines.M, 'M'),
      this.getText(matrix.lines.M2, 'M2'),
    ]);
    return [
      `🌟 Твой характер — аркан ${matrix.base.A}`,
      a,
      '',
      `🎯 Твоя миссия — аркан ${matrix.base.E}`,
      e,
      '',
      `❤️ Любовь — аркан ${matrix.lines.M}`,
      m,
      '',
      `💎 Деньги — аркан ${matrix.lines.M2}`,
      m2,
    ].join('\n');
  }
}

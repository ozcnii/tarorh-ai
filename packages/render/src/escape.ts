/**
 * XML-escape для подстановок в SVG-шаблон (system-design §11.1):
 * имя пользователя — недоверенный ввод, без экранирования это инъекция
 * разметки прямо в генерируемую картинку.
 */

// управляющие символы (кроме \t\n\r) недопустимы в XML 1.0 — выбрасываем
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function escapeXml(raw: string): string {
  return raw
    .replace(CONTROL_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

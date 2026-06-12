/**
 * Разбиение длинного текста под лимит Telegram (4096 символов на сообщение).
 * Режем по границам абзацев/строк, чтобы не рвать предложения посередине.
 * Понадобится и LLM-разборам (фича 08).
 */
export const TELEGRAM_MESSAGE_LIMIT = 4096;

export function splitMessage(text: string, limit: number = TELEGRAM_MESSAGE_LIMIT): string[] {
  if (text.length <= limit) return [text];

  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim().length > 0) chunks.push(current.trimEnd());
    current = '';
  };

  for (const paragraph of text.split('\n')) {
    // абзац сам длиннее лимита — твёрдая нарезка, не разрывая суррогатные пары (эмодзи)
    if (paragraph.length > limit) {
      pushCurrent();
      let i = 0;
      while (i < paragraph.length) {
        let end = Math.min(i + limit, paragraph.length);
        const last = paragraph.charCodeAt(end - 1);
        if (end < paragraph.length && last >= 0xd800 && last <= 0xdbff) end--; // high surrogate на границе
        chunks.push(paragraph.slice(i, end));
        i = end;
      }
      continue;
    }
    if (current.length + paragraph.length + 1 > limit) pushCurrent();
    current += (current ? '\n' : '') + paragraph;
  }
  pushCurrent();
  return chunks;
}

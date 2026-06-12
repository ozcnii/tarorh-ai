/**
 * Импорт контента из content/arcana/*.json в ArcanaDescription.
 * До появления админки (фича 20) файлы — канон: импорт ПЕРЕТИРАЕТ тексты в БД
 * (decisions §3.1). Запуск: pnpm --filter @taroth/db import:content
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { CONTENT_POSITIONS } from '@taroth/shared';

export interface ContentFile {
  position: string;
  title: string;
  /** ключ — номер аркана "1".."22" */
  texts: Record<string, string>;
}

export class ContentValidationError extends Error {
  constructor(file: string, problems: string[]) {
    super(`Контент ${file} невалиден:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ContentValidationError';
  }
}

export function validateContentFile(name: string, data: ContentFile): void {
  const problems: string[] = [];
  if (!data.position) problems.push('нет поля position');
  else if (!(CONTENT_POSITIONS as readonly string[]).includes(data.position)) {
    // ловит в т.ч. кириллическую «А» вместо латинской A в имени позиции
    problems.push(`неизвестная позиция «${data.position}» (допустимые: ${CONTENT_POSITIONS.join(', ')})`);
  }
  for (let n = 1; n <= 22; n++) {
    const text = data.texts?.[String(n)];
    if (!text) problems.push(`нет текста для аркана ${n}`);
    else if (text.trim().length < 300) problems.push(`аркан ${n}: текст короче 300 символов`);
  }
  if (problems.length > 0) throw new ContentValidationError(name, problems);
}

export async function importContentDir(prisma: PrismaClient, dir: string): Promise<number> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  // сначала валидируем все файлы и ловим дубль позиции (копипаст шаблона с забытым
  // полем position молча перетёр бы соседнюю позицию через upsert) — до записи в БД
  const parsed = await Promise.all(
    files.map(async (file) => {
      const data = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as ContentFile;
      validateContentFile(file, data);
      return { file, data };
    }),
  );
  const seen = new Map<string, string>();
  for (const { file, data } of parsed) {
    const prev = seen.get(data.position);
    if (prev) {
      throw new ContentValidationError(file, [
        `позиция «${data.position}» уже объявлена в ${prev} — дубликат потерял бы данные`,
      ]);
    }
    seen.set(data.position, file);
  }

  let imported = 0;
  for (const { data } of parsed) {
    for (let n = 1; n <= 22; n++) {
      const text = data.texts[String(n)]!.trim();
      await prisma.arcanaDescription.upsert({
        where: { arcanaNumber_position: { arcanaNumber: n, position: data.position } },
        create: { arcanaNumber: n, position: data.position, text },
        update: { text }, // файлы — канон до фичи 20
      });
      imported++;
    }
  }
  return imported;
}

// CLI
if (process.argv[1]?.includes('import-content')) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('import-content: DATABASE_URL не задан');
    process.exit(1);
  }
  const dir = process.argv[2] ?? path.resolve(process.cwd(), '../../content/arcana');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  importContentDir(prisma, dir)
    .then((n) => console.log(`import-content: загружено ${n} текстов из ${dir}`))
    .catch((e) => {
      console.error(String(e));
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

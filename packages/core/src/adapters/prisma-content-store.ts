/** Prisma-реализация ContentStore (тонкий адаптер). */
import type { PrismaClient } from '@taroth/db';
import type { ContentStore } from '../content.js';

export class PrismaContentStore implements ContentStore {
  constructor(private readonly prisma: PrismaClient) {}

  async findText(arcanaNumber: number, position: string): Promise<string | null> {
    const row = await this.prisma.arcanaDescription.findUnique({
      where: { arcanaNumber_position: { arcanaNumber, position } },
    });
    return row?.text ?? null;
  }
}

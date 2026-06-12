/** Prisma-реализация UserStore (тонкий адаптер, логики нет). */
import type { PrismaClient } from '@taroth/db';
import type { NewUserInput, UserRecord, UserStore } from '../ports.js';

const toRecord = (u: {
  id: bigint;
  referralCode: string;
  referrerId: bigint | null;
  tosAcceptedAt: Date | null;
}): UserRecord => ({
  id: u.id,
  referralCode: u.referralCode,
  referrerId: u.referrerId,
  tosAcceptedAt: u.tosAcceptedAt,
});

export class PrismaUserStore implements UserStore {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: bigint): Promise<UserRecord | null> {
    const u = await this.prisma.user.findUnique({ where: { id } });
    return u ? toRecord(u) : null;
  }

  async create(input: NewUserInput & { referralCode: string }): Promise<UserRecord> {
    // upsert: два конкурентных апдейта нового пользователя (быстрые двойные
    // сообщения) не падают на unique(id) — проигравший получает существующую запись
    const u = await this.prisma.user.upsert({
      where: { id: input.id },
      update: {},
      create: {
        id: input.id,
        username: input.username ?? null,
        firstName: input.firstName ?? null,
        languageCode: input.languageCode ?? null,
        referrerId: input.referrerId ?? null,
        referralCode: input.referralCode,
      },
    });
    return toRecord(u);
  }

  async setTosAccepted(id: bigint, at: Date): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { tosAcceptedAt: at } });
  }
}

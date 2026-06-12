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

export function createPrismaUserStore(prisma: PrismaClient): UserStore {
  return {
    async findById(id) {
      const u = await prisma.user.findUnique({ where: { id } });
      return u ? toRecord(u) : null;
    },
    async create(input: NewUserInput & { referralCode: string }) {
      const u = await prisma.user.create({
        data: {
          id: input.id,
          username: input.username ?? null,
          firstName: input.firstName ?? null,
          languageCode: input.languageCode ?? null,
          referrerId: input.referrerId ?? null,
          referralCode: input.referralCode,
        },
      });
      return toRecord(u);
    },
    async setTosAccepted(id, at) {
      await prisma.user.update({ where: { id }, data: { tosAcceptedAt: at } });
    },
  };
}

import { PrismaClient } from '@prisma/client';

/** Фабрика клиента: URL передаётся явно (валидированный env — на стороне процесса). */
export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: databaseUrl } } });
}

export { PrismaClient };
export * from '@prisma/client';

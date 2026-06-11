import { loadEnv } from '@taroth/shared';

// Точка входа app (Fastify + grammY появятся в фичах 03/06).
// Контракт каркаса: процесс не стартует с битым конфигом (system-design §11.1).
const env = loadEnv();
console.log(`[app] конфигурация валидна: BOT_MODE=${env.BOT_MODE}, NODE_ENV=${env.NODE_ENV}`);

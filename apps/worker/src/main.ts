import { loadEnv } from '@taroth/shared';

// Точка входа worker (BullMQ-консьюмеры и cron появятся в фичах 04+).
const env = loadEnv();
console.log(`[worker] конфигурация валидна: STORAGE_DRIVER=${env.STORAGE_DRIVER}`);

/**
 * Fastify-сервер webhook-режима (system-design §11.3):
 * принимает апдейты только с верным заголовком X-Telegram-Bot-Api-Secret-Token.
 * Вынесен из main.ts, чтобы проверяться тестами без Telegram (fastify.inject).
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { webhookCallback, type Bot } from 'grammy';

export const WEBHOOK_PATH = '/telegram/webhook';

export function createWebhookServer(bot: Bot, secretToken: string): FastifyInstance {
  const server = Fastify({ logger: false });
  server.post(WEBHOOK_PATH, webhookCallback(bot, 'fastify', { secretToken }));
  return server;
}

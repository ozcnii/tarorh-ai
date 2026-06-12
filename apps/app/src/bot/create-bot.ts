/**
 * Сборка grammY-бота (транспорт; вся логика — в @taroth/core).
 * Зависимости инжектируются — E2E-тесты работают без сети и БД.
 */
import { Bot, InlineKeyboard, type Context } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import {
  acceptTos,
  allowUserRequest,
  ensureUser,
  hasAcceptedTos,
  performEphemeralCalc,
  type Clock,
  type KeyValueStore,
  type Throttler,
  type UserStore,
} from '@taroth/core';
import { InvalidBirthDateError } from '@taroth/matrix';
import { formatPersonalResult } from './format-result.js';
import { parseBirthDateInput } from './parse-date.js';

export interface BotDeps {
  token: string;
  users: UserStore;
  kv: KeyValueStore;
  throttler: Throttler;
  now: Clock;
  /** лог без ПДн: только идентификаторы и тип события */
  log: (msg: string, fields?: Record<string, unknown>) => void;
  /** для тестов: пропуск getMe */
  botInfo?: UserFromGetMe;
}

const TOS_CALLBACK = 'tos:accept';

const WELCOME = [
  'Привет! Я считаю Матрицу Судьбы по дате рождения ✨',
  '',
  'Это развлекательный сервис. Чтобы продолжить, прими условия:',
  'пользовательское соглашение и политику конфиденциальности.',
].join('\n');

const ASK_DATE = 'А теперь пришли дату рождения — например, 21.03.1995 или «21 марта 1995» 🌙';

const DATE_HELP = [
  'Хм, не получилось разобрать дату 🤔',
  'Пришли её в формате 21.03.1995, 21/03/1995 или «21 марта 1995».',
].join('\n');

export function createBot(deps: BotDeps): Bot {
  const bot = new Bot(deps.token, deps.botInfo ? { botInfo: deps.botInfo } : undefined);

  // единый троттлер исходящих (system-design §12) — перед каждым Bot API вызовом
  bot.api.config.use(async (prev, method, payload, signal) => {
    await deps.throttler.acquire();
    return prev(method, payload, signal);
  });

  // error boundary: пользователю — мягко, в лог — без ПДн
  bot.catch((err) => {
    deps.log('bot:error', { update_id: err.ctx.update.update_id, error: String(err.error) });
    void err.ctx.reply('Что-то пошло не так, уже разбираемся 🙏 Попробуй ещё раз чуть позже.').catch(() => undefined);
  });

  bot.command('start', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const { user } = await ensureUser(
      deps.users,
      {
        id: BigInt(from.id),
        username: from.username,
        firstName: from.first_name,
        languageCode: from.language_code,
      },
      ctx.match || undefined, // payload: ref_X (гифты — фича 18)
    );
    if (hasAcceptedTos(user)) {
      await ctx.reply(`С возвращением! ${ASK_DATE}`);
      return;
    }
    await ctx.reply(WELCOME, {
      reply_markup: new InlineKeyboard().text('Принимаю 💜', TOS_CALLBACK),
    });
  });

  bot.callbackQuery(TOS_CALLBACK, async (ctx) => {
    const userId = BigInt(ctx.from.id);
    const { user } = await ensureUser(deps.users, { id: userId, firstName: ctx.from.first_name });
    if (!hasAcceptedTos(user)) await acceptTos(deps.users, userId, deps.now());
    await ctx.answerCallbackQuery({ text: 'Принято ✨' });
    await ctx.reply(ASK_DATE);
  });

  bot.on('message:text', async (ctx) => {
    const from = ctx.from;
    const userId = BigInt(from.id);

    // анти-флуд 30/мин — раньше любой работы
    if (!(await allowUserRequest({ kv: deps.kv, now: deps.now }, userId))) {
      deps.log('bot:rate_limited', { user_id: String(userId) });
      return; // молчим: отвечать на флуд — кормить его
    }

    // ToS-гейт: без принятия — только приглашение принять
    const { user } = await ensureUser(deps.users, {
      id: userId,
      username: from.username,
      firstName: from.first_name,
      languageCode: from.language_code,
    });
    if (!hasAcceptedTos(user)) {
      await ctx.reply(WELCOME, {
        reply_markup: new InlineKeyboard().text('Принимаю 💜', TOS_CALLBACK),
      });
      return;
    }

    const birthDate = parseBirthDateInput(ctx.message.text);
    if (!birthDate) {
      await ctx.reply(DATE_HELP);
      return;
    }

    try {
      const matrix = await performEphemeralCalc({ kv: deps.kv, now: deps.now }, userId, birthDate);
      deps.log('bot:calc_ok', { user_id: String(userId) }); // дату НЕ логируем (ПДн)
      await ctx.reply(formatPersonalResult(matrix));
    } catch (e) {
      if (e instanceof InvalidBirthDateError) {
        await ctx.reply(`Такой даты не бывает 🙈 ${e.message}. Попробуй ещё раз!`);
        return;
      }
      throw e;
    }
  });

  return bot;
}

export type { Context };

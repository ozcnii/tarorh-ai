/**
 * Сборка grammY-бота (транспорт; вся логика — в сервисах @taroth/core).
 * Сервисы инжектируются — E2E-тесты работают без сети и БД.
 */
import { Bot, InlineKeyboard, type Context } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import {
  MissingContentError,
  hasAcceptedTos,
  type CalcService,
  type ContentService,
  type LimitsService,
  type ProfileService,
  type Throttler,
} from '@taroth/core';
import { InvalidBirthDateError } from '@taroth/matrix';
import type { RenderPngJobData } from '@taroth/shared';
import { formatPersonalResult } from './format-result.js';
import { parseBirthDateInput } from './parse-date.js';
import { splitMessage } from './split-message.js';

export interface BotDeps {
  token: string;
  profile: ProfileService;
  calc: CalcService;
  content: ContentService;
  limits: LimitsService;
  throttler: Throttler;
  /** постановка рендера карточки в очередь (worker дорисует и пришлёт фото) */
  enqueueRenderPng: (data: RenderPngJobData) => Promise<void>;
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
    void err.ctx
      .reply('Что-то пошло не так, уже разбираемся 🙏 Попробуй ещё раз чуть позже.')
      .catch(() => undefined);
  });

  // анти-флуд РАНЬШЕ всех хендлеров: 30 апдейтов/мин на пользователя —
  // включая /start и callback (review фичи 03: флуд командами обходил лимит)
  bot.use(async (ctx, next) => {
    const from = ctx.from;
    if (!from) return next();
    if (await deps.limits.allowUserRequest(BigInt(from.id))) return next();
    deps.log('bot:rate_limited', { user_id: String(from.id), update_id: ctx.update.update_id });
    // молчим: отвечать на флуд — кормить его
  });

  bot.command('start', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const { user } = await deps.profile.ensureUser(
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

  // кнопки под карточкой: тизеры до реализации подписок (07) и ИИ-разборов (08)
  bot.callbackQuery('save:request', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply('Сохранение матриц входит в подписку — она появится совсем скоро ✨');
  });
  bot.callbackQuery('expand:request', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply('Расширенный ИИ-разбор уже в работе — загляни через пару дней 🔮');
  });

  bot.callbackQuery(TOS_CALLBACK, async (ctx) => {
    const userId = BigInt(ctx.from.id);
    const { user } = await deps.profile.ensureUser({ id: userId, firstName: ctx.from.first_name });
    if (!hasAcceptedTos(user)) await deps.profile.acceptTos(userId);
    await ctx.answerCallbackQuery({ text: 'Принято ✨' });
    await ctx.reply(ASK_DATE);
  });

  bot.on('message:text', async (ctx) => {
    const from = ctx.from;
    const userId = BigInt(from.id);

    // ToS-гейт: без принятия — только приглашение принять
    const { user } = await deps.profile.ensureUser({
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
      const matrix = await deps.calc.performEphemeralCalc(userId, birthDate);
      // correlationId: update_id; дату НЕ логируем (ПДн)
      deps.log('bot:calc_ok', { user_id: String(userId), update_id: ctx.update.update_id });
      await ctx.reply(formatPersonalResult(matrix));
      // бесплатный сводный разбор из базы описаний (PRD сценарий 1, без LLM);
      // отсутствие контента не ломает основной поток — лог и продолжаем
      try {
        // лимит Telegram 4096: после редактуры владельцем тексты могут вырасти
        for (const chunk of splitMessage(await deps.content.buildFreeSummary(matrix))) {
          await ctx.reply(chunk);
        }
      } catch (contentError) {
        if (!(contentError instanceof MissingContentError)) throw contentError;
        deps.log('bot:content_missing', { error: contentError.message });
      }
      // картинку дорисует worker и пришлёт следом (PRD: ≤ 3 c).
      // сбой очереди не должен ронять UX: карточка уже у пользователя
      try {
        await deps.enqueueRenderPng({
          chatId: ctx.chat.id,
          userId: String(userId),
          name: from.first_name,
          birthDate,
          format: 'square',
        });
      } catch (queueError) {
        deps.log('bot:enqueue_failed', { user_id: String(userId), error: String(queueError) });
        await ctx.reply('Картинка немного задерживается — пришлю, как будет готова 🎨').catch(() => undefined);
      }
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

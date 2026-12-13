import type { Env } from "../env";
import { assertValidEnvironment } from "../config";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import {
  claimTelegramUpdate,
  completeTelegramUpdate,
  failTelegramUpdate,
} from "../services/telegramUpdates";
import {
  assertValidWebhookSecret,
  isStartCommand,
  sendWelcomeMessage,
} from "../telegram/bot";
import {
  parseTelegramUpdate,
  readTelegramUpdateBody,
} from "../telegram/webhook";

export async function handleTelegramWebhook(
  request: Request,
  env: Env,
): Promise<Response> {
  assertValidEnvironment(env);
  await assertValidWebhookSecret(request, env);
  const rawBody = await readTelegramUpdateBody(request);
  const update = parseTelegramUpdate(rawBody);
  const claim = await claimTelegramUpdate(env.DB, update.update_id);

  if (claim.kind === "completed") {
    return jsonSuccess({ handled: true, duplicate: true });
  }

  if (claim.kind === "processing") {
    throw new ApiError(
      409,
      "UPDATE_IN_PROGRESS",
      "A atualização do Telegram já está em processamento.",
    );
  }

  try {
    const message = update.message;
    const isPrivate = message?.chat.type === "private";
    const isStart = isStartCommand(message?.text, env.TELEGRAM_BOT_USERNAME);

    if (!message || !isPrivate || !isStart) {
      await completeTelegramUpdate(env.DB, update.update_id, claim.token);
      return jsonSuccess({ handled: false });
    }

    await sendWelcomeMessage(env, message.chat.id);
    await completeTelegramUpdate(env.DB, update.update_id, claim.token);

    return jsonSuccess({ handled: true });
  } catch (error) {
    const errorCode =
      error instanceof ApiError ? error.code : "INTERNAL_ERROR";
    await failTelegramUpdate(
      env.DB,
      update.update_id,
      claim.token,
      errorCode,
    );
    throw error;
  }
}

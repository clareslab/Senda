import type { TelegramUpdate } from "../../shared/types/telegram";
import type { Env } from "../env";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import {
  assertValidWebhookSecret,
  isStartCommand,
  sendWelcomeMessage,
} from "../telegram/bot";

const MAX_UPDATE_BYTES = 100_000;

export async function handleTelegramWebhook(
  request: Request,
  env: Env,
): Promise<Response> {
  await assertValidWebhookSecret(request, env);

  const contentLength = Number(request.headers.get("content-length") ?? "0");

  if (Number.isFinite(contentLength) && contentLength > MAX_UPDATE_BYTES) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Atualização do Telegram muito grande.");
  }

  let update: TelegramUpdate;

  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    throw new ApiError(400, "INVALID_REQUEST", "Corpo da requisição inválido.");
  }

  if (typeof update !== "object" || update === null) {
    throw new ApiError(400, "INVALID_REQUEST", "Corpo da requisição inválido.");
  }

  const message = update.message;

  if (message && isStartCommand(message.text)) {
    await sendWelcomeMessage(env, message.chat.id);
  }

  return jsonSuccess({ handled: true });
}

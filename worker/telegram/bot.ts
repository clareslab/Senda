import type { Env } from "../env";
import { timingSafeEqual } from "../lib/crypto";
import { ApiError } from "../lib/errors";

const TELEGRAM_API_BASE_URL = "https://api.telegram.org";
const TELEGRAM_API_TIMEOUT_MS = 5000;

export function normalizeBotUsername(username: string | undefined): string {
  return (username ?? "").trim().replace(/^@/, "").toLowerCase();
}

export function isStartCommand(
  text: string | undefined,
  botUsername: string | undefined,
): boolean {
  if (!text) {
    return false;
  }

  const [command] = text.trim().split(/\s+/);

  if (!command) {
    return false;
  }

  if (command === "/start") {
    return true;
  }

  if (!command.startsWith("/start@")) {
    return false;
  }

  const mentionedUsername = command.slice("/start@".length).toLowerCase();
  const expectedUsername = normalizeBotUsername(botUsername);

  return expectedUsername.length > 0 && mentionedUsername === expectedUsername;
}

export async function assertValidWebhookSecret(
  request: Request,
  env: Env,
): Promise<void> {
  const expectedSecret = env.TELEGRAM_WEBHOOK_SECRET;

  if (!expectedSecret) {
    throw new ApiError(
      500,
      "BOT_NOT_CONFIGURED",
      "Webhook do Telegram não configurado.",
    );
  }

  const providedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");

  if (
    !providedSecret ||
    !(await timingSafeEqual(providedSecret, expectedSecret))
  ) {
    throw new ApiError(
      401,
      "INVALID_WEBHOOK_SECRET",
      "Assinatura do webhook inválida.",
    );
  }
}

export async function sendWelcomeMessage(
  env: Env,
  chatId: number,
): Promise<void> {
  await sendTelegramMessage(
    env,
    chatId,
    "Bem-vindo ao Habit App! Acompanhe seus hábitos todos os dias.",
  );
}

export async function sendTelegramMessage(
  env: Env,
  chatId: number,
  text: string,
): Promise<void> {
  if (!env.APP_BASE_URL || !env.TELEGRAM_BOT_TOKEN) {
    throw new ApiError(
      500,
      "BOT_NOT_CONFIGURED",
      "Integração do bot Telegram não configurada.",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    TELEGRAM_API_TIMEOUT_MS,
  );

  try {
    const response = await fetch(
      `${TELEGRAM_API_BASE_URL}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: "Abrir o Habit App",
                  web_app: { url: env.APP_BASE_URL },
                },
              ],
            ],
          },
        }),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new ApiError(
        502,
        "TELEGRAM_API_ERROR",
        "Não foi possível enviar a mensagem ao Telegram.",
      );
    }

    const body = (await response.json()) as unknown;

    if (
      typeof body !== "object" ||
      body === null ||
      !("ok" in body) ||
      body.ok !== true
    ) {
      throw new ApiError(
        502,
        "TELEGRAM_API_ERROR",
        "Não foi possível enviar a mensagem ao Telegram.",
      );
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      502,
      "TELEGRAM_API_ERROR",
      "Não foi possível enviar a mensagem ao Telegram.",
    );
  } finally {
    clearTimeout(timeout);
  }
}

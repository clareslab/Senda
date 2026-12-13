import type { Env } from "../env";
import { timingSafeEqual } from "../lib/crypto";
import { ApiError } from "../lib/errors";

const TELEGRAM_API_BASE_URL = "https://api.telegram.org";

export function isStartCommand(text: string | undefined): boolean {
  if (!text) {
    return false;
  }

  const [command] = text.trim().split(/\s+/);

  if (!command) {
    return false;
  }

  return command === "/start" || command.startsWith("/start@");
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
  if (!env.APP_BASE_URL || !env.TELEGRAM_BOT_TOKEN) {
    throw new ApiError(
      500,
      "BOT_NOT_CONFIGURED",
      "Integração do bot Telegram não configurada.",
    );
  }

  const response = await fetch(
    `${TELEGRAM_API_BASE_URL}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: "Bem-vindo ao Habit App! Acompanhe seus hábitos todos os dias.",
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
    },
  );

  if (!response.ok) {
    throw new ApiError(
      502,
      "TELEGRAM_API_ERROR",
      "Não foi possível enviar a mensagem ao Telegram.",
    );
  }
}

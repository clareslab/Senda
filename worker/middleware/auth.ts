import type { TelegramUserData } from "../../shared/types/telegram";
import type { Env } from "../env";
import { ApiError } from "../lib/errors";
import { validateTelegramInitData } from "../telegram/auth";

export const DEFAULT_AUTH_MAX_AGE_SECONDS = 86400;

export interface AuthenticatedIdentity {
  telegramUser: TelegramUserData;
}

export function getAuthMaxAgeSeconds(env: Env): number {
  const rawValue = env.TELEGRAM_AUTH_MAX_AGE_SECONDS;

  if (!rawValue) {
    return DEFAULT_AUTH_MAX_AGE_SECONDS;
  }

  const parsedValue = Number(rawValue);

  if (!Number.isInteger(parsedValue) || parsedValue <= 0) {
    return DEFAULT_AUTH_MAX_AGE_SECONDS;
  }

  return parsedValue;
}

export async function requireTelegramIdentity(
  request: Request,
  env: Env,
): Promise<AuthenticatedIdentity> {
  const header = request.headers.get("Authorization");

  if (!header) {
    throw new ApiError(401, "AUTH_REQUIRED", "Autenticação Telegram obrigatória.");
  }

  const separatorIndex = header.indexOf(" ");

  if (separatorIndex < 0) {
    throw new ApiError(401, "AUTH_REQUIRED", "Autenticação Telegram obrigatória.");
  }

  const scheme = header.slice(0, separatorIndex);
  const initData = header.slice(separatorIndex + 1).trim();

  if (scheme.toLowerCase() !== "tma" || !initData) {
    throw new ApiError(401, "AUTH_REQUIRED", "Autenticação Telegram obrigatória.");
  }

  const telegramUser = await validateTelegramInitData(initData, {
    botToken: env.TELEGRAM_BOT_TOKEN,
    maxAgeSeconds: getAuthMaxAgeSeconds(env),
  });

  return { telegramUser };
}

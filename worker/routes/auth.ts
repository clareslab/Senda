import type { Env } from "../env";
import { assertValidEnvironment } from "../config";
import { extractBearerToken } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { validateTelegramInitData } from "../telegram/auth";
import { createSession, revokeSession } from "../services/sessions";
import { findOrCreateUser } from "../services/users";

export const TELEGRAM_INIT_DATA_MAX_AGE_SECONDS = 3600;
export const TELEGRAM_INIT_DATA_HEADER = "X-Telegram-Init-Data";

function getInitData(request: Request): string {
  const initData = request.headers.get(TELEGRAM_INIT_DATA_HEADER)?.trim();

  if (!initData) {
    throw new ApiError(
      401,
      "AUTH_REQUIRED",
      "Dados de autenticação Telegram obrigatórios.",
    );
  }

  return initData;
}

export async function handleCreateSession(
  request: Request,
  env: Env,
): Promise<Response> {
  assertValidEnvironment(env);
  const initData = getInitData(request);
  const telegramUser = await validateTelegramInitData(initData, {
    botToken: env.TELEGRAM_BOT_TOKEN,
    maxAgeSeconds: TELEGRAM_INIT_DATA_MAX_AGE_SECONDS,
  });
  const user = await findOrCreateUser(env.DB, telegramUser);
  const session = await createSession(env.DB, user.id);

  return jsonSuccess(
    {
      token: session.token,
      expiresAt: session.expiresAt,
    },
    {
      headers: {
        "Cache-Control": "no-store, private",
        Pragma: "no-cache",
      },
    },
  );
}

export async function handleRevokeSession(
  request: Request,
  env: Env,
): Promise<Response> {
  const token = extractBearerToken(request);
  const revoked = await revokeSession(env.DB, token);

  return jsonSuccess(
    { revoked },
    {
      headers: {
        "Cache-Control": "no-store, private",
        Pragma: "no-cache",
      },
    },
  );
}

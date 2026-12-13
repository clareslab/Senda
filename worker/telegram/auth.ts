import type { TelegramUserData } from "../../shared/types/telegram";
import { timingSafeEqual } from "../lib/crypto";
import { ApiError } from "../lib/errors";

const encoder = new TextEncoder();
const MAX_INIT_DATA_LENGTH = 4096;
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const CLOCK_SKEW_TOLERANCE_SECONDS = 60;

export interface TelegramAuthOptions {
  botToken: string;
  maxAgeSeconds: number;
  nowSeconds?: number;
}

function invalidAuthData(): ApiError {
  return new ApiError(
    401,
    "INVALID_AUTH_DATA",
    "Dados de autenticação Telegram inválidos.",
  );
}

async function hmacSha256(key: BufferSource, message: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function buildDataCheckString(params: URLSearchParams): string {
  const pairs: Array<[string, string]> = [];

  params.forEach((value, key) => {
    if (key === "hash") {
      return;
    }
    pairs.push([key, value]);
  });

  pairs.sort((left, right) => {
    if (left[0] === right[0]) {
      return 0;
    }
    return left[0] < right[0] ? -1 : 1;
  });

  return pairs.map(([key, value]) => `${key}=${value}`).join("\n");
}

function parseTelegramUser(rawUser: string): TelegramUserData {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawUser);
  } catch {
    throw invalidAuthData();
  }

  if (typeof parsed !== "object" || parsed === null) {
    throw invalidAuthData();
  }

  const candidate = parsed as Record<string, unknown>;

  if (typeof candidate.id !== "number" || !Number.isSafeInteger(candidate.id)) {
    throw invalidAuthData();
  }

  const user: TelegramUserData = { id: candidate.id };

  if (typeof candidate.first_name === "string") {
    user.first_name = candidate.first_name;
  }
  if (typeof candidate.last_name === "string") {
    user.last_name = candidate.last_name;
  }
  if (typeof candidate.username === "string") {
    user.username = candidate.username;
  }
  if (typeof candidate.language_code === "string") {
    user.language_code = candidate.language_code;
  }
  if (typeof candidate.is_premium === "boolean") {
    user.is_premium = candidate.is_premium;
  }

  return user;
}

export async function validateTelegramInitData(
  initData: string,
  options: TelegramAuthOptions,
): Promise<TelegramUserData> {
  if (!initData || initData.length > MAX_INIT_DATA_LENGTH) {
    throw invalidAuthData();
  }

  if (!options.botToken) {
    throw new ApiError(
      500,
      "AUTH_NOT_CONFIGURED",
      "Autenticação Telegram não configurada.",
    );
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");

  if (!receivedHash || !HASH_PATTERN.test(receivedHash)) {
    throw invalidAuthData();
  }

  const dataCheckString = buildDataCheckString(params);
  const secretKey = await hmacSha256(encoder.encode("WebAppData"), options.botToken);
  const computedHash = toHex(await hmacSha256(secretKey, dataCheckString));

  if (!(await timingSafeEqual(computedHash, receivedHash))) {
    throw invalidAuthData();
  }

  const authDate = Number(params.get("auth_date"));

  if (!Number.isInteger(authDate)) {
    throw invalidAuthData();
  }

  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (nowSeconds - authDate > options.maxAgeSeconds) {
    throw new ApiError(
      401,
      "AUTH_EXPIRED",
      "Os dados de autenticação Telegram expiraram.",
    );
  }

  if (authDate - nowSeconds > CLOCK_SKEW_TOLERANCE_SECONDS) {
    throw invalidAuthData();
  }

  const rawUser = params.get("user");

  if (!rawUser) {
    throw invalidAuthData();
  }

  return parseTelegramUser(rawUser);
}

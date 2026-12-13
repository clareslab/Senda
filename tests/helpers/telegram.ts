import type { TelegramUserData } from "../../shared/types/telegram";

export const TEST_BOT_TOKEN = "123456789:TEST_ONLY_BOT_TOKEN";
export const FIXED_TELEGRAM_AUTH_DATE = 1700000000;
export const FIXED_TELEGRAM_HASH =
  "438d3c2a655faaddc965b590c3dab86fb5072b278f6a737b24f35b2c6f1d09e8";
export const FIXED_TELEGRAM_INIT_DATA =
  "auth_date=1700000000&query_id=TEST_QUERY_ID&user=%7B%22id%22%3A123456%2C%22first_name%22%3A%22Ana%22%2C%22last_name%22%3A%22Souza%22%2C%22username%22%3A%22ana%22%7D&hash=438d3c2a655faaddc965b590c3dab86fb5072b278f6a737b24f35b2c6f1d09e8";

const encoder = new TextEncoder();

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

export interface BuildInitDataOptions {
  user: TelegramUserData;
  authDate?: number;
  botToken?: string;
  extraFields?: Record<string, string>;
}

export async function buildInitData(
  options: BuildInitDataOptions,
): Promise<string> {
  const botToken = options.botToken ?? TEST_BOT_TOKEN;
  const authDate = options.authDate ?? Math.floor(Date.now() / 1000);

  const fields: Record<string, string> = {
    auth_date: String(authDate),
    query_id: "TEST_QUERY_ID",
    user: JSON.stringify(options.user),
    ...options.extraFields,
  };

  const dataCheckString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n");

  const secretKey = await hmacSha256(encoder.encode(botToken), "WebAppData");
  const hash = toHex(await hmacSha256(secretKey, dataCheckString));

  return new URLSearchParams({ ...fields, hash }).toString();
}

export async function buildTamperedInitData(
  options: BuildInitDataOptions,
): Promise<string> {
  const initData = await buildInitData(options);
  const params = new URLSearchParams(initData);
  params.set("user", JSON.stringify({ id: 999999, first_name: "Intruso" }));

  return params.toString();
}

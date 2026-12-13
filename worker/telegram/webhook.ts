import type { TelegramUpdate } from "../../shared/types/telegram";
import { ApiError } from "../lib/errors";

export const MAX_TELEGRAM_UPDATE_BYTES = 100_000;
const MAX_TELEGRAM_TEXT_LENGTH = 4096;

function invalidRequest(): ApiError {
  return new ApiError(400, "INVALID_REQUEST", "Corpo da requisição inválido.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function parseTelegramUpdate(rawBody: string): TelegramUpdate {
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw invalidRequest();
  }

  if (!isRecord(parsed)) {
    throw invalidRequest();
  }

  if (!isSafeInteger(parsed.update_id) || parsed.update_id <= 0) {
    throw invalidRequest();
  }

  const update: TelegramUpdate = { update_id: parsed.update_id };

  if (parsed.message === undefined) {
    return update;
  }

  if (!isRecord(parsed.message)) {
    throw invalidRequest();
  }

  const message = parsed.message;

  if (!isSafeInteger(message.message_id) || message.message_id <= 0) {
    throw invalidRequest();
  }

  if (!isRecord(message.chat)) {
    throw invalidRequest();
  }

  if (!isSafeInteger(message.chat.id)) {
    throw invalidRequest();
  }

  if (typeof message.chat.type !== "string") {
    throw invalidRequest();
  }

  if (
    message.text !== undefined &&
    (typeof message.text !== "string" ||
      message.text.length > MAX_TELEGRAM_TEXT_LENGTH)
  ) {
    throw invalidRequest();
  }

  let fromId: number | undefined;

  if (message.from !== undefined) {
    if (!isRecord(message.from) || !isSafeInteger(message.from.id)) {
      throw invalidRequest();
    }

    fromId = message.from.id;
  }

  update.message = {
    message_id: message.message_id,
    chat: {
      id: message.chat.id,
      type: message.chat.type,
    },
    ...(typeof message.text === "string" ? { text: message.text } : {}),
    ...(isRecord(message.from) && fromId !== undefined
      ? {
          from: {
            id: fromId,
            ...(typeof message.from.first_name === "string"
              ? { first_name: message.from.first_name }
              : {}),
            ...(typeof message.from.username === "string"
              ? { username: message.from.username }
              : {}),
          },
        }
      : {}),
  };

  return update;
}

export async function readTelegramUpdateBody(request: Request): Promise<string> {
  const contentLength = request.headers.get("Content-Length");

  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      throw invalidRequest();
    }

    if (Number(contentLength) > MAX_TELEGRAM_UPDATE_BYTES) {
      throw new ApiError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Atualização do Telegram muito grande.",
      );
    }
  }

  if (!request.body) {
    throw invalidRequest();
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    totalBytes += value.byteLength;

    if (totalBytes > MAX_TELEGRAM_UPDATE_BYTES) {
      await reader.cancel();
      throw new ApiError(
        413,
        "PAYLOAD_TOO_LARGE",
        "Atualização do Telegram muito grande.",
      );
    }

    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(body);
  } catch {
    throw invalidRequest();
  }
}

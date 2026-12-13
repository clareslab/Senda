import { describe, expect, it } from "vitest";

import { validateTelegramInitData } from "../../worker/telegram/auth";
import {
  buildInitData,
  buildTamperedInitData,
  FIXED_TELEGRAM_AUTH_DATE,
  FIXED_TELEGRAM_HASH,
  FIXED_TELEGRAM_INIT_DATA,
  TEST_BOT_TOKEN,
} from "../helpers/telegram";

const MAX_AGE_SECONDS = 3600;

const OFFICIAL_INIT_DATA_WITH_SIGNATURE =
  "auth_date=1700000000&query_id=TEST_QUERY_ID&signature=Ed25519_reference_signature_value&user=%7B%22id%22%3A123456%2C%22first_name%22%3A%22Ana%22%2C%22last_name%22%3A%22Souza%22%2C%22username%22%3A%22ana%22%7D&hash=2543fbe8a7a8674c936a45861c18ec49986093f1f368dfe1ecc9cd97edb4c6d9";

const telegramUser = {
  id: 123456,
  first_name: "Ana",
  last_name: "Souza",
  username: "ana",
};

async function hmacSha256(
  key: BufferSource,
  message: string,
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message));
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

describe("validateTelegramInitData", () => {
  it("aceita um vetor fixo com hash esperado", async () => {
    const user = await validateTelegramInitData(FIXED_TELEGRAM_INIT_DATA, {
      botToken: TEST_BOT_TOKEN,
      maxAgeSeconds: MAX_AGE_SECONDS,
      nowSeconds: FIXED_TELEGRAM_AUTH_DATE + 60,
    });

    expect(user).toEqual({
      id: 123456,
      first_name: "Ana",
      last_name: "Souza",
      username: "ana",
    });
    expect(new URLSearchParams(FIXED_TELEGRAM_INIT_DATA).get("hash")).toBe(
      FIXED_TELEGRAM_HASH,
    );
  });

  it("aceita vetor oficial assinado que inclui o campo signature", async () => {
    const user = await validateTelegramInitData(
      OFFICIAL_INIT_DATA_WITH_SIGNATURE,
      {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
        nowSeconds: FIXED_TELEGRAM_AUTH_DATE + 60,
      },
    );

    expect(user).toEqual({
      id: 123456,
      first_name: "Ana",
      last_name: "Souza",
      username: "ana",
    });
  });

  it("rejeita hash calculado com a chave e a mensagem do HMAC invertidas", async () => {
    const dataCheckString = [
      `auth_date=${FIXED_TELEGRAM_AUTH_DATE}`,
      "query_id=TEST_QUERY_ID",
      `user=${JSON.stringify(telegramUser)}`,
    ].join("\n");

    const invertedSecretKey = await hmacSha256(
      new TextEncoder().encode(TEST_BOT_TOKEN),
      "WebAppData",
    );
    const invertedHash = toHex(
      await hmacSha256(invertedSecretKey, dataCheckString),
    );

    const initData = new URLSearchParams({
      auth_date: String(FIXED_TELEGRAM_AUTH_DATE),
      query_id: "TEST_QUERY_ID",
      user: JSON.stringify(telegramUser),
      hash: invertedHash,
    }).toString();

    await expect(
      validateTelegramInitData(initData, {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
        nowSeconds: FIXED_TELEGRAM_AUTH_DATE + 60,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("aceita dados de autenticação válidos", async () => {
    const initData = await buildInitData({ user: telegramUser });

    const user = await validateTelegramInitData(initData, {
      botToken: TEST_BOT_TOKEN,
      maxAgeSeconds: MAX_AGE_SECONDS,
    });

    expect(user).toMatchObject({
      id: telegramUser.id,
      first_name: telegramUser.first_name,
      last_name: telegramUser.last_name,
      username: telegramUser.username,
    });
  });

  it("rejeita assinatura inválida", async () => {
    const initData = await buildInitData({
      user: telegramUser,
      botToken: "987654321:OTHER_TEST_TOKEN",
    });

    await expect(
      validateTelegramInitData(initData, {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("rejeita payload adulterado", async () => {
    const initData = await buildTamperedInitData({ user: telegramUser });

    await expect(
      validateTelegramInitData(initData, {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("rejeita dados de autenticação ausentes", async () => {
    await expect(
      validateTelegramInitData("", {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("rejeita dados de autenticação expirados", async () => {
    const initData = await buildInitData({
      user: telegramUser,
      authDate: Math.floor(Date.now() / 1000) - MAX_AGE_SECONDS - 60,
    });

    await expect(
      validateTelegramInitData(initData, {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "AUTH_EXPIRED", status: 401 });
  });

  it("rejeita dados malformados", async () => {
    await expect(
      validateTelegramInitData("não-é-init-data", {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("rejeita payload sem usuário", async () => {
    const initData = await buildInitData({
      user: telegramUser,
      extraFields: { user: "" },
    });

    await expect(
      validateTelegramInitData(initData, {
        botToken: TEST_BOT_TOKEN,
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "INVALID_AUTH_DATA", status: 401 });
  });

  it("rejeita quando o token do bot não está configurado", async () => {
    const initData = await buildInitData({ user: telegramUser });

    await expect(
      validateTelegramInitData(initData, {
        botToken: "",
        maxAgeSeconds: MAX_AGE_SECONDS,
      }),
    ).rejects.toMatchObject({ code: "AUTH_NOT_CONFIGURED", status: 500 });
  });
});

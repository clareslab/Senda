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

const telegramUser = {
  id: 123456,
  first_name: "Ana",
  last_name: "Souza",
  username: "ana",
};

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

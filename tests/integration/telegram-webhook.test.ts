import { afterEach, describe, expect, it, vi } from "vitest";

import worker from "../../worker/index";
import {
  apiRequest,
  createTestEnv,
  TEST_APP_BASE_URL,
  TEST_WEBHOOK_SECRET,
} from "../helpers/env";

const testEnv = createTestEnv();

interface TelegramSendMessagePayload {
  chat_id: number;
  text: string;
  reply_markup: {
    inline_keyboard: Array<
      Array<{ text: string; web_app: { url: string } }>
    >;
  };
}

function stubTelegramApi() {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ ok: true, result: { message_id: 1 } }),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Webhook do Telegram", () => {
  it("rejeita requisições sem o segredo configurado", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/telegram/webhook", {
        method: "POST",
        body: { update_id: 1 },
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "INVALID_WEBHOOK_SECRET" },
    });
  });

  it("rejeita corpo inválido", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/telegram/webhook", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": TEST_WEBHOOK_SECRET },
        body: undefined,
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "INVALID_REQUEST" },
    });
  });

  it("responde ao comando /start com botão para abrir o Mini App", async () => {
    const fetchMock = stubTelegramApi();

    const response = await worker.fetch(
      apiRequest("/api/v1/telegram/webhook", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": TEST_WEBHOOK_SECRET },
        body: {
          update_id: 10,
          message: {
            message_id: 5,
            text: "/start",
            chat: { id: 777, type: "private" },
            from: { id: 777, first_name: "Ana" },
          },
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: { handled: true },
      error: null,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [requestUrl, requestInit] = fetchMock.mock.calls[0];

    expect(String(requestUrl)).toContain("/sendMessage");
    expect(String(requestUrl)).not.toContain(TEST_APP_BASE_URL);

    const payload = JSON.parse(
      String(requestInit?.body),
    ) as TelegramSendMessagePayload;

    expect(payload.chat_id).toBe(777);
    expect(payload.text).toContain("Habit App");
    expect(payload.reply_markup.inline_keyboard[0][0].web_app.url).toBe(
      TEST_APP_BASE_URL,
    );
  });

  it("ignora mensagens que não são comandos", async () => {
    const fetchMock = stubTelegramApi();

    const response = await worker.fetch(
      apiRequest("/api/v1/telegram/webhook", {
        method: "POST",
        headers: { "X-Telegram-Bot-Api-Secret-Token": TEST_WEBHOOK_SECRET },
        body: {
          update_id: 11,
          message: {
            message_id: 6,
            text: "Olá",
            chat: { id: 888, type: "private" },
          },
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

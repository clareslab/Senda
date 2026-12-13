import { env } from "cloudflare:workers";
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

interface TelegramUpdateRow {
  status: "PROCESSING" | "COMPLETED" | "FAILED";
  attempts: number;
  last_error_code: string | null;
}

function stubTelegramApi() {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ ok: true, result: { message_id: 1 } }),
  );

  vi.stubGlobal("fetch", fetchMock);

  return fetchMock;
}

function webhookRequest(body: unknown) {
  return apiRequest("/api/v1/telegram/webhook", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": TEST_WEBHOOK_SECRET },
    body,
  });
}

function startUpdate(updateId: number, text = "/start") {
  return {
    update_id: updateId,
    message: {
      message_id: updateId + 1000,
      text,
      chat: { id: 777, type: "private" },
      from: { id: 777, first_name: "Ana" },
    },
  };
}

function getUpdateRow(updateId: number): Promise<TelegramUpdateRow | null> {
  return (env as unknown as { DB: D1Database }).DB
    .prepare(
      "SELECT status, attempts, last_error_code FROM telegram_updates WHERE update_id = ?",
    )
    .bind(updateId)
    .first<TelegramUpdateRow>();
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

  it.each([
    null,
    [],
    "texto",
    { update_id: "10" },
    { update_id: 0 },
    { update_id: 1.5 },
    { update_id: 1, message: null },
    { update_id: 1, message: { message_id: 1 } },
    { update_id: 1, message: { message_id: 1, chat: { id: 1 } } },
    { update_id: 1, message: { message_id: 1, chat: { id: 1, type: 1 } } },
    {
      update_id: 1,
      message: { message_id: 1, chat: { id: 1, type: "private" }, text: 10 },
    },
  ])("rejeita payload estruturalmente inválido", async (body) => {
    const fetchMock = stubTelegramApi();
    const response = await worker.fetch(webhookRequest(body), testEnv);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "INVALID_REQUEST" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejeita payload maior que o limite sem depender do Content-Length", async () => {
    const body = JSON.stringify({ update_id: 12, padding: "x".repeat(100_001) });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    });
    const request = new Request(
      "https://api.example.test/api/v1/telegram/webhook",
      {
        method: "POST",
        headers: {
          "X-Telegram-Bot-Api-Secret-Token": TEST_WEBHOOK_SECRET,
          "Content-Type": "application/json",
        },
        body: stream,
        duplex: "half",
      } as RequestInit & { duplex: "half" },
    );

    const response = await worker.fetch(request, testEnv);

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "PAYLOAD_TOO_LARGE" },
    });
  });

  it("responde ao comando /start com botão para abrir o Mini App", async () => {
    const fetchMock = stubTelegramApi();

    const response = await worker.fetch(
      webhookRequest(startUpdate(10)),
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

  it("aceita menção ao username do próprio bot", async () => {
    const fetchMock = stubTelegramApi();
    const response = await worker.fetch(
      webhookRequest(startUpdate(13, "/start@test_bot")),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignora menção ao username de outro bot", async () => {
    const fetchMock = stubTelegramApi();
    const response = await worker.fetch(
      webhookRequest(startUpdate(14, "/start@other_bot")),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { handled: false },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ignora mensagens que não são comandos", async () => {
    const fetchMock = stubTelegramApi();
    const response = await worker.fetch(
      webhookRequest({
        update_id: 11,
        message: {
          message_id: 6,
          text: "Olá",
          chat: { id: 888, type: "private" },
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ignora mensagens em chats não privados", async () => {
    const fetchMock = stubTelegramApi();
    const response = await worker.fetch(
      webhookRequest({
        update_id: 15,
        message: {
          message_id: 7,
          text: "/start",
          chat: { id: 999, type: "group" },
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { handled: false },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deduplica o mesmo update_id", async () => {
    const fetchMock = stubTelegramApi();

    const firstResponse = await worker.fetch(
      webhookRequest(startUpdate(20)),
      testEnv,
    );
    const secondResponse = await worker.fetch(
      webhookRequest(startUpdate(20)),
      testEnv,
    );

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    await expect(secondResponse.json()).resolves.toMatchObject({
      data: { handled: true, duplicate: true },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(getUpdateRow(20)).resolves.toMatchObject({
      status: "COMPLETED",
      attempts: 1,
    });
  });

  it("processa apenas uma execução concorrente do mesmo update_id", async () => {
    let releaseResponse: ((response: Response) => void) | undefined;
    const pendingResponse = new Promise<Response>((resolve) => {
      releaseResponse = resolve;
    });
    const fetchMock = vi.fn(async () => pendingResponse);
    vi.stubGlobal("fetch", fetchMock);

    const firstRequest = worker.fetch(webhookRequest(startUpdate(21)), testEnv);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const secondResponse = await worker.fetch(
      webhookRequest(startUpdate(21)),
      testEnv,
    );

    expect(secondResponse.status).toBe(409);
    await expect(secondResponse.json()).resolves.toMatchObject({
      error: { code: "UPDATE_IN_PROGRESS" },
    });

    releaseResponse?.(
      Response.json({ ok: true, result: { message_id: 1 } }),
    );
    const firstResponse = await firstRequest;

    expect(firstResponse.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(getUpdateRow(21)).resolves.toMatchObject({
      status: "COMPLETED",
      attempts: 1,
    });
  });

  it("recupera uma atualização com estado FAILED", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("temporarily unavailable"))
      .mockResolvedValueOnce(
        Response.json({ ok: true, result: { message_id: 1 } }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const failedResponse = await worker.fetch(
      webhookRequest(startUpdate(22)),
      testEnv,
    );

    expect(failedResponse.status).toBe(502);
    await expect(getUpdateRow(22)).resolves.toMatchObject({
      status: "FAILED",
      attempts: 1,
      last_error_code: "TELEGRAM_API_ERROR",
    });

    const recoveredResponse = await worker.fetch(
      webhookRequest(startUpdate(22)),
      testEnv,
    );

    expect(recoveredResponse.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(getUpdateRow(22)).resolves.toMatchObject({
      status: "COMPLETED",
      attempts: 2,
    });
  });
});

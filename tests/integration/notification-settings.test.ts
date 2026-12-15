import { describe, expect, it } from "vitest";

import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Ana" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

describe("API de preferências de notificação", () => {
  it("devolve os padrões na primeira consulta", async () => {
    const sessionToken = await sessionFor(5001);
    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", { sessionToken }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: {
        settings: {
          primaryEnabled: true,
          primaryTime: "20:00",
          secondaryEnabled: true,
          secondaryTime: "08:00",
        },
      },
    });
  });

  it("atualiza e persiste as preferências", async () => {
    const sessionToken = await sessionFor(5002);

    const update = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken,
        body: {
          primaryEnabled: true,
          primaryTime: "14:00",
          secondaryEnabled: false,
          secondaryTime: "08:00",
        },
      }),
      testEnv,
    );

    expect(update.status).toBe(200);

    const read = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", { sessionToken }),
      testEnv,
    );

    await expect(read.json()).resolves.toMatchObject({
      data: {
        settings: {
          primaryEnabled: true,
          primaryTime: "14:00",
          secondaryEnabled: false,
        },
      },
    });
  });

  it("recusa horários idênticos com as duas notificações ativas", async () => {
    const sessionToken = await sessionFor(5003);
    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken,
        body: {
          primaryEnabled: true,
          primaryTime: "14:00",
          secondaryEnabled: true,
          secondaryTime: "14:00",
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("recusa horário fora dos horários padronizados", async () => {
    const sessionToken = await sessionFor(5004);
    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken,
        body: { primaryTime: "07:30" },
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("recusa horário inválido", async () => {
    const sessionToken = await sessionFor(5007);
    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken,
        body: { primaryTime: "8h" },
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
  });

  it("mantém as preferências isoladas por usuário", async () => {
    const sessionA = await sessionFor(5005);
    const sessionB = await sessionFor(5006);

    await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken: sessionA,
        body: { primaryTime: "22:00" },
      }),
      testEnv,
    );

    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", { sessionToken: sessionB }),
      testEnv,
    );

    await expect(response.json()).resolves.toMatchObject({
      data: { settings: { primaryTime: "20:00" } },
    });
  });

  it("exige autenticação", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/notifications/settings"),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AUTH_REQUIRED" },
    });
  });
});

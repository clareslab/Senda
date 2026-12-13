import { describe, expect, it } from "vitest";

import worker from "../../worker/index";
import { apiRequest, createTestEnv, TEST_APP_BASE_URL } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

describe("API", () => {
  it("responde ao endpoint de saúde", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/health"),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      success: true,
      data: { status: "healthy" },
      error: null,
    });
  });

  it("rejeita requisição sem autenticação em /me", async () => {
    const response = await worker.fetch(apiRequest("/api/v1/me"), testEnv);

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      data: null,
      error: { code: "AUTH_REQUIRED" },
    });
  });

  it("rejeita autenticação inválida em /me", async () => {
    const initData = await buildInitData({
      user: { id: 1, first_name: "Ana" },
      botToken: "987654321:OTHER_TEST_TOKEN",
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { initData }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "INVALID_AUTH_DATA" },
    });
  });

  it("rejeita autenticação expirada em /me", async () => {
    const initData = await buildInitData({
      user: { id: 1, first_name: "Ana" },
      authDate: Math.floor(Date.now() / 1000) - 90000,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { initData }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "AUTH_EXPIRED" },
    });
  });

  it("retorna o usuário autenticado em /me", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana", username: "ana" },
      botToken: TEST_BOT_TOKEN,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { initData }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      error: null,
      data: {
        firstName: "Ana",
        username: "ana",
        timezone: "America/Sao_Paulo",
        onboardingCompleted: false,
      },
    });
  });

  it("rejeita métodos não suportados", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/me", { method: "POST" }),
      testEnv,
    );

    expect(response.status).toBe(405);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "METHOD_NOT_ALLOWED" },
    });
  });

  it("retorna 404 para rotas inexistentes", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/desconhecido"),
      testEnv,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "NOT_FOUND" },
    });
  });

  it("rejeita requisições de origem não permitida", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/health", { origin: "https://origem-indevida.example" }),
      testEnv,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "FORBIDDEN_ORIGIN" },
    });
  });

  it("permite requisições da origem configurada", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/health", { origin: TEST_APP_BASE_URL }),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      TEST_APP_BASE_URL,
    );
  });
});

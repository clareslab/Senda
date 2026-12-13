import { describe, expect, it, vi } from "vitest";

import worker from "../../worker/index";
import {
  apiRequest,
  createTestEnv,
  createTestSession,
  TEST_APP_BASE_URL,
} from "../helpers/env";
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

  it("aplica headers de segurança às respostas da API", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/health"),
      testEnv,
    );

    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'none'",
    );
  });

  it("ativa HSTS fora do desenvolvimento", async () => {
    const productionEnv = createTestEnv({ APP_ENV: "production" });
    const response = await worker.fetch(
      apiRequest("/api/v1/live"),
      productionEnv,
    );

    expect(response.headers.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
  });

  it("separa liveness de readiness", async () => {
    const failingDatabase = {
      prepare: () => ({
        first: async () => {
          throw new Error("database unavailable");
        },
      }),
    } as unknown as D1Database;
    const invalidEnv = createTestEnv({
      DB: failingDatabase,
      TELEGRAM_BOT_TOKEN: "",
    });

    const liveResponse = await worker.fetch(
      apiRequest("/api/v1/live"),
      invalidEnv,
    );
    const healthResponse = await worker.fetch(
      apiRequest("/api/v1/health"),
      invalidEnv,
    );

    expect(liveResponse.status).toBe(200);
    await expect(liveResponse.json()).resolves.toMatchObject({
      data: { status: "alive" },
    });
    expect(healthResponse.status).toBe(503);
    await expect(healthResponse.json()).resolves.toMatchObject({
      success: false,
      error: { code: "SERVICE_UNAVAILABLE" },
    });
  });

  it("devolve o mesmo request ID na resposta e no log", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const response = await worker.fetch(
      apiRequest("/api/v1/health"),
      testEnv,
    );
    const requestId = response.headers.get("X-Request-Id");
    const logEntry = logSpy.mock.calls
      .map((call) => JSON.parse(String(call[0])) as { requestId?: string })
      .find((entry) => entry.requestId === requestId);

    expect(requestId).toBeTruthy();
    expect(logEntry).toBeDefined();
    logSpy.mockRestore();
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

  it("rejeita criação de sessão sem initData", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", { method: "POST" }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "AUTH_REQUIRED" },
    });
  });

  it("rejeita initData inválido na troca de sessão", async () => {
    const initData = await buildInitData({
      user: { id: 1, first_name: "Ana" },
      botToken: "987654321:OTHER_TEST_TOKEN",
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", { method: "POST", initData }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "INVALID_AUTH_DATA" },
    });
  });

  it("rejeita initData com mais de 3600 segundos", async () => {
    const initData = await buildInitData({
      user: { id: 1, first_name: "Ana" },
      authDate: Math.floor(Date.now() / 1000) - 3601,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", { method: "POST", initData }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "AUTH_EXPIRED" },
    });
  });

  it("recusa uma configuração de ambiente com placeholder", async () => {
    const initData = await buildInitData({
      user: { id: 43, first_name: "Ana" },
      botToken: TEST_BOT_TOKEN,
    });
    const invalidEnv = createTestEnv({
      APP_BASE_URL: "https://replace-with-mini-app.example",
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", { method: "POST", initData }),
      invalidEnv,
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "ENVIRONMENT_INVALID" },
    });
  });

  it("troca initData por uma sessão válida de 30 minutos", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana", username: "ana" },
      botToken: TEST_BOT_TOKEN,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", { method: "POST", initData }),
      testEnv,
    );
    const body = (await response.json()) as {
      success: boolean;
      data: { token: string; expiresAt: string };
    };

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
    expect(body.success).toBe(true);
    expect(body.data.token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const expiresInSeconds =
      (Date.parse(body.data.expiresAt) - Date.now()) / 1000;
    expect(expiresInSeconds).toBeGreaterThan(1795);
    expect(expiresInSeconds).toBeLessThanOrEqual(1800);
  });

  it("retorna o usuário autenticado em /me", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana", username: "ana" },
      botToken: TEST_BOT_TOKEN,
    });
    const sessionToken = await createTestSession(initData);

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { sessionToken }),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, private");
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

  it("conclui o onboarding do usuário", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana", username: "ana" },
      botToken: TEST_BOT_TOKEN,
    });
    const sessionToken = await createTestSession(initData);

    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        method: "PATCH",
        sessionToken,
        body: { onboardingCompleted: true },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      error: null,
      data: { onboardingCompleted: true },
    });

    const profileResponse = await worker.fetch(
      apiRequest("/api/v1/me", { sessionToken }),
      testEnv,
    );

    await expect(profileResponse.json()).resolves.toMatchObject({
      data: { onboardingCompleted: true },
    });
  });

  it("rejeita onboardingCompleted com tipo inválido", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana" },
      botToken: TEST_BOT_TOKEN,
    });
    const sessionToken = await createTestSession(initData);

    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        method: "PATCH",
        sessionToken,
        body: { onboardingCompleted: "sim" },
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("rejeita corpo inválido em PATCH /me", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana" },
      botToken: TEST_BOT_TOKEN,
    });
    const sessionToken = await createTestSession(initData);

    const response = await worker.fetch(
      new Request("https://api.example.test/api/v1/me", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          "Content-Type": "application/json",
        },
        body: "{conteudo-invalido",
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("rejeita PATCH /me sem autenticação", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        method: "PATCH",
        body: { onboardingCompleted: true },
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "AUTH_REQUIRED" },
    });
  });

  it("rejeita initData bruto nas rotas protegidas", async () => {
    const initData = await buildInitData({
      user: { id: 42, first_name: "Ana" },
      botToken: TEST_BOT_TOKEN,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { authorization: `tma ${initData}` }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "SESSION_INVALID" },
    });
  });

  it("rejeita token de sessão inválido", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        sessionToken: "invalid-session-token",
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "SESSION_INVALID" },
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

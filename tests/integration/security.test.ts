import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { getTodayIso } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

const PROTECTED_ROUTES = [
  "/api/v1/me",
  "/api/v1/habits",
  "/api/v1/categories",
  "/api/v1/habit-library",
  "/api/v1/logs",
  "/api/v1/daily-summary",
  "/api/v1/calendar",
  "/api/v1/notifications/settings",
  "/api/v1/gamification/summary",
  "/api/v1/gamification/history",
  "/api/v1/achievements",
  "/api/v1/goals",
  "/api/v1/analytics/overview",
  "/api/v1/analytics/daily",
  "/api/v1/analytics/habits",
  "/api/v1/analytics/categories",
  "/api/v1/analytics/weekly",
  "/api/v1/analytics/monthly",
];

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Seg" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

describe("segurança", () => {
  it("exige autenticação em todas as rotas protegidas", async () => {
    for (const route of PROTECTED_ROUTES) {
      const response = await worker.fetch(
        apiRequest(route),
        testEnv,
      );

      expect(response.status, `rota ${route}`).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "AUTH_REQUIRED" },
      });
    }
  });

  it("recusa token de sessão inválido", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        authorization: "Bearer token_invalido_com_43_caracteres_aaaaaaa",
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "SESSION_INVALID" },
    });
  });

  it("recusa scheme de autorização diferente de Bearer", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/me", {
        authorization: "Basic YWRtaW46c2VjcmV0",
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
  });

  it("recusa origem não permitida", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/live", { origin: "https://atacante.example" }),
      testEnv,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "FORBIDDEN_ORIGIN" },
    });
  });

  it("aceita a origem configurada e devolve o CORS correspondente", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/live", {
        origin: "https://mini-app.example.test",
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "https://mini-app.example.test",
    );
  });

  it("aplica cabecalhos de seguranca nas respostas", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/live"),
      testEnv,
    );

    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "default-src 'none'",
    );
    expect(response.headers.get("X-Request-Id")).toEqual(expect.any(String));
  });

  it("recusa metodo nao suportado nas rotas", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/habits", { method: "DELETE" }),
      testEnv,
    );

    expect(response.status).toBe(405);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "METHOD_NOT_ALLOWED" },
    });
  });

  it("recusa rota inexistente sem revelar detalhes", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/nao-existe"),
      testEnv,
    );

    expect(response.status).toBe(404);
    const body = await response.text();

    expect(body).not.toContain("atacante");
    expect(body).not.toContain("stack");
    expect(JSON.parse(body)).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("recusa initData adulterado", async () => {
    const initData = await buildInitData({
      user: { id: 5001, first_name: "Falso" },
      botToken: TEST_BOT_TOKEN,
    });
    const tampered = initData.replace(/user=.*?&/, "user=%7B%22id%22%3A999999%7D&");

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", {
        method: "POST",
        initData: tampered,
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "INVALID_AUTH_DATA" },
    });
  });

  it("recusa initData expirado", async () => {
    const initData = await buildInitData({
      user: { id: 5002, first_name: "Expirado" },
      botToken: TEST_BOT_TOKEN,
      authDate: Math.floor(Date.now() / 1000) - 7200,
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/auth/session", {
        method: "POST",
        initData,
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AUTH_EXPIRED" },
    });
  });

  it("recusa payload grande no webhook do Telegram", async () => {
    const response = await worker.fetch(
      new Request("https://api.example.test/api/v1/telegram/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": "test-webhook-secret",
          "Content-Length": "200000",
        },
        body: JSON.stringify({ update_id: 1 }),
      }),
      testEnv,
    );

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PAYLOAD_TOO_LARGE" },
    });
  });

  it("recusa payload do webhook sem segredo valido", async () => {
    const response = await worker.fetch(
      new Request("https://api.example.test/api/v1/telegram/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Bot-Api-Secret-Token": "segredo-errado",
        },
        body: JSON.stringify({ update_id: 1 }),
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "INVALID_WEBHOOK_SECRET" },
    });
  });

  it("nao devolve dados sensiveis nas respostas de erro", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/habits/not-a-number", {
        authorization: "Bearer invalido",
      }),
      testEnv,
    );
    const body = await response.text();

    expect(body).not.toContain(TEST_BOT_TOKEN);
    expect(body).not.toContain("test-webhook-secret");
    expect(body).not.toContain("Authorization");
  });

  it("ignora tentativas de injecao em parametros de data", async () => {
    const sessionToken = await sessionFor(5003);

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/daily?from=${encodeURIComponent(
          "2026-01-01' OR '1'='1",
        )}&to=${encodeURIComponent("2026-01-02') OR 1=1--")}`,
        { sessionToken },
      ),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("nao aceita identificador de habito fora do formato numerico", async () => {
    const sessionToken = await sessionFor(5004);

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${encodeURIComponent("1 OR 1=1")}`, {
        sessionToken,
      }),
      testEnv,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "HABIT_NOT_FOUND" },
    });
  });

  it("nao aceita rota com segmentos adicionais no identificador", async () => {
    const sessionToken = await sessionFor(5005);
    const today = getTodayIso();

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/1;DROP%20TABLE%20habits/logs/${today}`, {
        sessionToken,
      }),
      testEnv,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("mantem a tabela de usuarios intacta apos tentativas de injecao", async () => {
    const db = (env as unknown as { DB: D1Database }).DB;
    const row = await db
      .prepare("SELECT COUNT(*) AS total FROM users")
      .first<{ total: number }>();

    expect(row?.total).toBeGreaterThan(0);
  });
});

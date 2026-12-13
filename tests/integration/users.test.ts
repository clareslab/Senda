import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface UserRow {
  id: number;
  telegram_id: string;
  first_name: string | null;
  username: string | null;
  timezone: string;
  onboarding_completed: number;
  created_at: string;
  updated_at: string;
}

async function requestMe(telegramId: number, firstName: string) {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: firstName, username: firstName.toLowerCase() },
    botToken: TEST_BOT_TOKEN,
  });

  const sessionToken = await createTestSession(initData);
  const response = await worker.fetch(
    apiRequest("/api/v1/me", { sessionToken }),
    testEnv,
  );

  return response;
}

async function selectUser(telegramId: string): Promise<UserRow | null> {
  const db = (env as unknown as { DB: D1Database }).DB;

  return db
    .prepare(
      "SELECT id, telegram_id, first_name, username, timezone, onboarding_completed, created_at, updated_at FROM users WHERE telegram_id = ?",
    )
    .bind(telegramId)
    .first<UserRow>();
}

async function countUsersByTelegramId(telegramId: string): Promise<number> {
  const db = (env as unknown as { DB: D1Database }).DB;
  const row = await db
    .prepare("SELECT COUNT(*) AS total FROM users WHERE telegram_id = ?")
    .bind(telegramId)
    .first<{ total: number }>();

  return row?.total ?? 0;
}

describe("Identificação de usuários", () => {
  it("cria o usuário no primeiro acesso", async () => {
    const response = await requestMe(1001, "Ana");

    expect(response.status).toBe(200);

    const user = await selectUser("1001");
    expect(user).not.toBeNull();
    expect(user?.first_name).toBe("Ana");
    expect(user?.username).toBe("ana");
    expect(user?.timezone).toBe("America/Sao_Paulo");
    expect(user?.onboarding_completed).toBe(0);
    expect(user?.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(user?.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("identifica o mesmo usuário em acessos seguintes", async () => {
    const firstResponse = await requestMe(1002, "Bruno");
    const secondResponse = await requestMe(1002, "Bruno");

    const firstBody = (await firstResponse.json()) as {
      data: { createdAt: string };
    };
    const secondBody = (await secondResponse.json()) as {
      data: { createdAt: string };
    };

    expect(secondBody.data.createdAt).toBe(firstBody.data.createdAt);
    await expect(countUsersByTelegramId("1002")).resolves.toBe(1);
  });

  it("mantém usuários diferentes isolados", async () => {
    const anaResponse = await requestMe(2001, "Ana");
    const brunoResponse = await requestMe(2002, "Bruno");

    const anaBody = (await anaResponse.json()) as {
      data: { firstName: string; username: string };
    };
    const brunoBody = (await brunoResponse.json()) as {
      data: { firstName: string; username: string };
    };

    expect(anaBody.data.firstName).toBe("Ana");
    expect(anaBody.data.username).toBe("ana");
    expect(brunoBody.data.firstName).toBe("Bruno");
    expect(brunoBody.data.username).toBe("bruno");

    expect(JSON.stringify(anaBody)).not.toContain("Bruno");
    expect(JSON.stringify(brunoBody)).not.toContain("Ana");
  });

  it("persiste o usuário no banco após a requisição", async () => {
    await requestMe(3001, "Carla");

    const user = await selectUser("3001");
    expect(user).not.toBeNull();
    expect(user?.telegram_id).toBe("3001");
  });

  it("recusa valores inválidos para onboarding_completed", async () => {
    const db = (env as unknown as { DB: D1Database }).DB;
    const now = new Date().toISOString();

    await expect(
      db
        .prepare(
          "INSERT INTO users (telegram_id, first_name, username, timezone, onboarding_completed, created_at, updated_at) VALUES (?, ?, ?, 'America/Sao_Paulo', 2, ?, ?)",
        )
        .bind("4002", "Inválido", "invalido", now, now)
        .run(),
    ).rejects.toThrow();

    await requestMe(4003, "Válido");

    await expect(
      db
        .prepare(
          "UPDATE users SET onboarding_completed = 2 WHERE telegram_id = ?",
        )
        .bind("4003")
        .run(),
    ).rejects.toThrow();
  });

  it("impede duplicidade do telegram_id no banco", async () => {
    await requestMe(4001, "Diego");

    const db = (env as unknown as { DB: D1Database }).DB;

    await expect(
      db
        .prepare(
          "INSERT INTO users (telegram_id, first_name, username, timezone, onboarding_completed, created_at, updated_at) VALUES (?, ?, ?, 'America/Sao_Paulo', 0, ?, ?)",
        )
        .bind("4001", "Outro", "outro", new Date().toISOString(), new Date().toISOString())
        .run(),
    ).rejects.toThrow();
  });
});

import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { addDays, getTodayIso } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface GamificationSummary {
  points: number;
  level: number;
  levelName: string;
  currentStreak: number;
  bestStreak: number;
  completedDays: number;
}

interface HistoryEntry {
  id: number;
  eventType: string;
  points: number;
  description: string;
  referenceId: string | null;
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Bruno" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

async function createHabit(
  sessionToken: string,
  body: Record<string, unknown>,
): Promise<number> {
  const response = await worker.fetch(
    apiRequest("/api/v1/habits", { method: "POST", sessionToken, body }),
    testEnv,
  );
  const payload = (await response.json()) as {
    success: boolean;
    data: { habit: { id: number } };
  };

  if (!payload.success) {
    throw new Error("hábito de teste não criado");
  }

  return payload.data.habit.id;
}

async function putLog(
  sessionToken: string,
  habitId: number,
  dateIso: string,
  status: string,
): Promise<Response> {
  return worker.fetch(
    apiRequest(`/api/v1/habits/${habitId}/logs/${dateIso}`, {
      method: "PUT",
      sessionToken,
      body: { status },
    }),
    testEnv,
  );
}

async function summary(sessionToken: string): Promise<GamificationSummary> {
  const response = await worker.fetch(
    apiRequest("/api/v1/gamification/summary", { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as {
    data: { summary: GamificationSummary };
  };

  return payload.data.summary;
}

async function history(
  sessionToken: string,
  query = "",
): Promise<{ entries: HistoryEntry[]; nextCursor: string | null }> {
  const response = await worker.fetch(
    apiRequest(`/api/v1/gamification/history${query}`, { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as {
    data: { entries: HistoryEntry[]; nextCursor: string | null };
  };

  return payload.data;
}

async function achievements(
  sessionToken: string,
): Promise<{ code: string; unlockedAt: string | null }[]> {
  const response = await worker.fetch(
    apiRequest("/api/v1/achievements", { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as {
    data: { achievements: { code: string; unlockedAt: string | null }[] };
  };

  return payload.data.achievements;
}

describe("API de gamificação", () => {
  it("concede pontos por hábito realizado e por dia completo", async () => {
    const sessionToken = await sessionFor(4101);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const result = await summary(sessionToken);

    expect(result.points).toBe(30);
    expect(result.level).toBe(1);
    expect(result.levelName).toBe("Iniciante");
    expect(result.currentStreak).toBe(1);
    expect(result.bestStreak).toBe(1);
    expect(result.completedDays).toBe(1);
  });

  it("não duplica pontos quando o registro é repetido", async () => {
    const sessionToken = await sessionFor(4102);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Meditar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");
    await putLog(sessionToken, habitId, today, "DONE");
    await putLog(sessionToken, habitId, today, "NOT_DONE");
    await putLog(sessionToken, habitId, today, "DONE");

    const result = await summary(sessionToken);

    expect(result.points).toBe(30);
  });

  it("mantém os pontos concedidos após correção do registro", async () => {
    const sessionToken = await sessionFor(4103);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");
    await putLog(sessionToken, habitId, today, "NOT_DONE");

    const result = await summary(sessionToken);

    expect(result.points).toBe(30);
    expect(result.currentStreak).toBe(0);
  });

  it("desbloqueia as conquistas de primeiro hábito e primeiro dia completo", async () => {
    const sessionToken = await sessionFor(4104);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Beber água",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const list = await achievements(sessionToken);

    expect(list.map((item) => item.code)).toEqual([
      "first_habit_done",
      "first_complete_day",
      "first_week_complete",
    ]);
    expect(list[0].unlockedAt).toEqual(expect.any(String));
    expect(list[1].unlockedAt).toEqual(expect.any(String));
    expect(list[2].unlockedAt).toBeNull();
  });

  it("concede bônus e conquista ao completar sete dias seguidos", async () => {
    const sessionToken = await sessionFor(4105);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Dormir cedo",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -6),
    });

    for (let offset = -6; offset <= 0; offset += 1) {
      const response = await putLog(
        sessionToken,
        habitId,
        addDays(today, offset),
        "DONE",
      );

      expect(response.status).toBe(200);
    }

    const result = await summary(sessionToken);

    expect(result.points).toBe(7 * 30 + 50);
    expect(result.currentStreak).toBe(7);
    expect(result.bestStreak).toBe(7);
    expect(result.completedDays).toBe(7);

    const list = await achievements(sessionToken);
    const week = list.find((item) => item.code === "first_week_complete");

    expect(week?.unlockedAt).toEqual(expect.any(String));
  });

  it("lista o histórico paginado", async () => {
    const sessionToken = await sessionFor(4106);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Estudar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const firstPage = await history(sessionToken, "?limit=1");

    expect(firstPage.entries).toHaveLength(1);
    expect(firstPage.entries[0]).toMatchObject({
      eventType: "DAY_COMPLETE",
      points: 20,
      description: "Dia completo",
      referenceId: today,
    });
    expect(firstPage.nextCursor).toEqual(expect.any(String));

    const secondPage = await history(
      sessionToken,
      `?limit=1&cursor=${firstPage.nextCursor}`,
    );

    expect(secondPage.entries).toHaveLength(1);
    expect(secondPage.entries[0]).toMatchObject({
      eventType: "HABIT_DONE",
      points: 10,
    });
    expect(secondPage.nextCursor).toBeNull();
  });

  it("recusa parâmetros inválidos no histórico", async () => {
    const sessionToken = await sessionFor(4107);

    const response = await worker.fetch(
      apiRequest("/api/v1/gamification/history?limit=zero", { sessionToken }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("não expõe os pontos de outro usuário", async () => {
    const sessionA = await sessionFor(4108);
    const sessionB = await sessionFor(4109);
    const today = getTodayIso();
    const habitId = await createHabit(sessionA, {
      name: "Privado",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionA, habitId, today, "DONE");

    const result = await summary(sessionB);

    expect(result.points).toBe(0);
    expect(result.completedDays).toBe(0);
  });

  it("exige autenticação nos endpoints de gamificação", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/gamification/summary"),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AUTH_REQUIRED" },
    });
  });

  it("registra exatamente um evento por tipo no ledger", async () => {
    const sessionToken = await sessionFor(4110);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Correr",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const db = (env as unknown as { DB: D1Database }).DB;
    const rows = await db
      .prepare(
        `SELECT event_type, COUNT(*) AS total FROM points_history
         WHERE user_id = (SELECT id FROM users WHERE telegram_id = '4110')
         GROUP BY event_type
         ORDER BY event_type`,
      )
      .all<{ event_type: string; total: number }>();

    expect(rows.results).toEqual([
      { event_type: "DAY_COMPLETE", total: 1 },
      { event_type: "HABIT_DONE", total: 1 },
    ]);
  });
});

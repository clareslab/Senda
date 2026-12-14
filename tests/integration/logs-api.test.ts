import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { addDays, getTodayIso } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface DailyHabit {
  habitId: number;
  name: string;
  state: string;
  logStatus: string | null;
  canEdit: boolean;
}

interface DailySummary {
  date: string;
  habits: DailyHabit[];
  progress: {
    completed: number;
    scheduled: number;
    percentage: number;
    isComplete: boolean;
  };
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Ana" },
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

async function dailySummary(
  sessionToken: string,
  dateIso: string,
): Promise<DailySummary> {
  const response = await worker.fetch(
    apiRequest(`/api/v1/daily-summary?date=${dateIso}`, { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as {
    success: boolean;
    data: DailySummary;
  };

  return payload.data;
}

describe("API de registros", () => {
  it("registra realização e reflete no resumo do dia", async () => {
    const sessionToken = await sessionFor(4001);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    const response = await putLog(sessionToken, habitId, today, "DONE");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { status: "DONE", state: "DONE" },
    });

    const summary = await dailySummary(sessionToken, today);
    const habit = summary.habits.find((item) => item.habitId === habitId);

    expect(habit?.state).toBe("DONE");
    expect(habit?.logStatus).toBe("DONE");
    expect(summary.progress).toMatchObject({
      completed: 1,
      scheduled: 1,
      percentage: 100,
      isComplete: true,
    });
  });

  it("atualiza o registro existente sem duplicar", async () => {
    const sessionToken = await sessionFor(4002);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Meditar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");
    const response = await putLog(sessionToken, habitId, today, "NOT_DONE");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { status: "NOT_DONE", state: "NOT_DONE" },
    });

    const db = (env as unknown as { DB: D1Database }).DB;
    const rows = await db
      .prepare(
        "SELECT COUNT(*) AS total FROM habit_logs WHERE habit_id = ? AND log_date = ?",
      )
      .bind(habitId, today)
      .first<{ total: number }>();

    expect(rows?.total).toBe(1);
  });

  it("recusa status inválido", async () => {
    const sessionToken = await sessionFor(4003);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    const response = await putLog(sessionToken, habitId, today, "QUASE");

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("recusa datas futuras e datas antigas demais", async () => {
    const sessionToken = await sessionFor(4004);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Beber água",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -6),
    });

    const future = await putLog(
      sessionToken,
      habitId,
      addDays(today, 1),
      "DONE",
    );
    const old = await putLog(
      sessionToken,
      habitId,
      addDays(today, -8),
      "DONE",
    );

    expect(future.status).toBe(400);
    expect(old.status).toBe(400);
    await expect(old.json()).resolves.toMatchObject({
      error: { code: "LOG_DATE_NOT_EDITABLE" },
    });
  });

  it("permite corrigir os seis dias anteriores", async () => {
    const sessionToken = await sessionFor(4005);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -6),
    });

    const response = await putLog(
      sessionToken,
      habitId,
      addDays(today, -6),
      "DONE",
    );

    expect(response.status).toBe(200);
  });

  it("recusa registro em dia não previsto pela frequência", async () => {
    const sessionToken = await sessionFor(4006);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Segunda e quarta",
      categoryId: 1,
      frequencyType: "WEEKDAYS",
      weekdays: [1, 3],
      startDate: addDays(today, -6),
    });

    const notScheduled = await putLog(
      sessionToken,
      habitId,
      addDays(today, -1),
      "DONE",
    );

    expect(notScheduled.status).toBe(400);
    await expect(notScheduled.json()).resolves.toMatchObject({
      error: { code: "HABIT_NOT_APPLICABLE" },
    });
  });

  it("recusa registro em hábito de outro usuário", async () => {
    const sessionA = await sessionFor(4007);
    const sessionB = await sessionFor(4008);
    const today = getTodayIso();
    const habitId = await createHabit(sessionA, {
      name: "Privado",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    const response = await putLog(sessionB, habitId, today, "DONE");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "HABIT_NOT_FOUND" },
    });
  });

  it("remove o registro e devolve o estado derivado", async () => {
    const sessionToken = await sessionFor(4009);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Limpar a casa",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitId}/logs/${today}`, {
        method: "DELETE",
        sessionToken,
      }),
      testEnv,
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { state: "PENDING" },
    });
  });

  it("marca dias passados sem registro como encerrados sem registro", async () => {
    const sessionToken = await sessionFor(4010);
    const today = getTodayIso();
    const yesterday = addDays(today, -1);
    const habitId = await createHabit(sessionToken, {
      name: "Dormir cedo",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -6),
    });

    const summary = await dailySummary(sessionToken, yesterday);
    const habit = summary.habits.find((item) => item.habitId === habitId);

    expect(habit?.state).toBe("UNRECORDED_CLOSED");
    expect(habit?.canEdit).toBe(true);
  });

  it("lista os registros do período", async () => {
    const sessionToken = await sessionFor(4011);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Estudar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/logs?from=${addDays(today, -2)}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const payload = (await response.json()) as {
      data: { logs: { habitId: number; status: string; logDate: string }[] };
    };

    expect(response.status).toBe(200);
    expect(payload.data.logs).toEqual([
      {
        habitId,
        habitName: "Estudar",
        logDate: today,
        status: "DONE",
        source: "USER",
        updatedAt: expect.any(String),
      },
    ]);
  });

  it("devolve o calendário com o progresso de cada dia", async () => {
    const sessionToken = await sessionFor(4012);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -3),
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/calendar?from=${addDays(today, -2)}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const payload = (await response.json()) as {
      data: {
        days: {
          date: string;
          completed: number;
          scheduled: number;
          percentage: number;
          isComplete: boolean;
        }[];
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.days).toHaveLength(3);
    expect(payload.data.days[0]).toMatchObject({
      date: addDays(today, -2),
      completed: 0,
      scheduled: 1,
      percentage: 0,
      isComplete: false,
    });
    expect(payload.data.days[2]).toMatchObject({
      date: today,
      completed: 1,
      scheduled: 1,
      percentage: 100,
      isComplete: true,
    });
  });

  it("recusa intervalo inválido no calendário", async () => {
    const sessionToken = await sessionFor(4013);
    const today = getTodayIso();

    const response = await worker.fetch(
      apiRequest(`/api/v1/calendar?from=${today}&to=2020-01-01`, {
        sessionToken,
      }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("exige autenticação para registrar", async () => {
    const today = getTodayIso();
    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/1/logs/${today}`, {
        method: "PUT",
        body: { status: "DONE" },
      }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "AUTH_REQUIRED" },
    });
  });
});

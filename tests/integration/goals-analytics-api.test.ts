import { describe, expect, it } from "vitest";

import { addDays, getTodayIso } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface Goal {
  id: number;
  title: string;
  goalType: string;
  habitId: number | null;
  targetValue: number;
  metric: string;
  periodStart: string;
  periodEnd: string;
  active: boolean;
  progress: number;
  percentage: number;
  status: string;
}

interface Overview {
  period: string;
  from: string;
  to: string;
  totalCompletions: number;
  totalScheduled: number;
  completeDays: number;
  consistency: number;
  points: number;
  level: number;
  currentStreak: number;
  bestStreak: number;
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Carla" },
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
): Promise<void> {
  await worker.fetch(
    apiRequest(`/api/v1/habits/${habitId}/logs/${dateIso}`, {
      method: "PUT",
      sessionToken,
      body: { status },
    }),
    testEnv,
  );
}

async function createGoal(
  sessionToken: string,
  body: Record<string, unknown>,
): Promise<{ status: number; goal: Goal | null }> {
  const response = await worker.fetch(
    apiRequest("/api/v1/goals", { method: "POST", sessionToken, body }),
    testEnv,
  );
  const payload = (await response.json()) as {
    success: boolean;
    data?: { goal?: Goal };
  };

  return {
    status: response.status,
    goal: payload.success ? payload.data?.goal ?? null : null,
  };
}

async function listGoals(sessionToken: string): Promise<Goal[]> {
  const response = await worker.fetch(
    apiRequest("/api/v1/goals", { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as { data: { goals: Goal[] } };

  return payload.data.goals;
}

async function overview(
  sessionToken: string,
  period: string,
): Promise<Overview> {
  const response = await worker.fetch(
    apiRequest(`/api/v1/analytics/overview?period=${period}`, { sessionToken }),
    testEnv,
  );
  const payload = (await response.json()) as { data: { overview: Overview } };

  return payload.data.overview;
}

describe("API de metas", () => {
  it("cria meta semanal e calcula o progresso", async () => {
    const sessionToken = await sessionFor(4201);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -3),
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const created = await createGoal(sessionToken, {
      title: "Caminhar três vezes",
      goalType: "WEEKLY",
      habitId: null,
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: addDays(today, -6),
      periodEnd: today,
    });

    expect(created.status).toBe(201);
    expect(created.goal).toMatchObject({
      title: "Caminhar três vezes",
      goalType: "WEEKLY",
      targetValue: 3,
      metric: "COMPLETIONS",
      active: true,
      progress: 1,
      percentage: 33,
      status: "IN_PROGRESS",
    });
  });

  it("conclui meta ao atingir o objetivo", async () => {
    const sessionToken = await sessionFor(4202);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Meditar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const created = await createGoal(sessionToken, {
      title: "Meditar uma vez",
      goalType: "HABIT",
      habitId,
      targetValue: 1,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    expect(created.goal).toMatchObject({
      progress: 1,
      percentage: 100,
      status: "COMPLETED",
    });
  });

  it("recusa meta individual sem hábito", async () => {
    const sessionToken = await sessionFor(4203);
    const today = getTodayIso();

    const created = await createGoal(sessionToken, {
      title: "Caminhar",
      goalType: "HABIT",
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    expect(created.status).toBe(400);
  });

  it("recusa meta com hábito de outro usuário", async () => {
    const sessionA = await sessionFor(4204);
    const sessionB = await sessionFor(4205);
    const today = getTodayIso();
    const habitId = await createHabit(sessionA, {
      name: "Privado",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    const created = await createGoal(sessionB, {
      title: "Privado",
      goalType: "HABIT",
      habitId,
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    expect(created.status).toBe(404);
  });

  it("atualiza a meta do próprio usuário", async () => {
    const sessionToken = await sessionFor(4206);
    const today = getTodayIso();
    const created = await createGoal(sessionToken, {
      title: "Meta original",
      goalType: "WEEKLY",
      habitId: null,
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    const goalId = created.goal?.id ?? 0;

    const response = await worker.fetch(
      apiRequest(`/api/v1/goals/${goalId}`, {
        method: "PATCH",
        sessionToken,
        body: { title: "Meta ajustada", targetValue: 5 },
      }),
      testEnv,
    );
    const payload = (await response.json()) as { data: { goal: Goal } };

    expect(response.status).toBe(200);
    expect(payload.data.goal).toMatchObject({
      title: "Meta ajustada",
      targetValue: 5,
    });
  });

  it("recusa alteração de meta de outro usuário", async () => {
    const sessionA = await sessionFor(4207);
    const sessionB = await sessionFor(4208);
    const today = getTodayIso();
    const created = await createGoal(sessionA, {
      title: "Meta privada",
      goalType: "WEEKLY",
      habitId: null,
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    const response = await worker.fetch(
      apiRequest(`/api/v1/goals/${created.goal?.id ?? 0}`, {
        method: "PATCH",
        sessionToken: sessionB,
        body: { title: "Invadida" },
      }),
      testEnv,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "GOAL_NOT_FOUND" },
    });
  });

  it("encerra a meta preservando o histórico", async () => {
    const sessionToken = await sessionFor(4209);
    const today = getTodayIso();
    const created = await createGoal(sessionToken, {
      title: "Meta encerrada",
      goalType: "WEEKLY",
      habitId: null,
      targetValue: 3,
      metric: "COMPLETIONS",
      periodStart: today,
      periodEnd: today,
    });

    const response = await worker.fetch(
      apiRequest(`/api/v1/goals/${created.goal?.id ?? 0}`, {
        method: "DELETE",
        sessionToken,
      }),
      testEnv,
    );
    const payload = (await response.json()) as { data: { goal: Goal } };

    expect(response.status).toBe(200);
    expect(payload.data.goal).toMatchObject({
      active: false,
      status: "CLOSED",
    });

    const goals = await listGoals(sessionToken);

    expect(goals).toHaveLength(1);
  });

  it("exige autenticação para listar metas", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/goals"),
      testEnv,
    );

    expect(response.status).toBe(401);
  });
});

describe("API de analytics", () => {
  it("resume o período semanal com totais e consistência", async () => {
    const sessionToken = await sessionFor(4210);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -2),
    });

    await putLog(sessionToken, habitId, today, "DONE");
    await putLog(sessionToken, habitId, addDays(today, -1), "NOT_DONE");

    const all = await overview(sessionToken, "all");

    expect(all.period).toBe("all");
    expect(all.from).toBe(addDays(today, -2));
    expect(all.to).toBe(today);
    expect(all.totalCompletions).toBe(1);
    expect(all.totalScheduled).toBe(3);
    expect(all.completeDays).toBe(1);
    expect(all.consistency).toBe(33);
    expect(all.points).toBeGreaterThan(0);
    expect(all.level).toBe(1);

    const week = await overview(sessionToken, "week");

    expect(week.period).toBe("week");
    expect(week.to).toBe(today);
    expect(week.totalCompletions).toBeLessThanOrEqual(all.totalCompletions);
    expect(week.totalScheduled).toBeLessThanOrEqual(all.totalScheduled);
  });

  it("recusa período inválido", async () => {
    const sessionToken = await sessionFor(4211);

    const response = await worker.fetch(
      apiRequest("/api/v1/analytics/overview?period=year", { sessionToken }),
      testEnv,
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("detalha o desempenho por hábito", async () => {
    const sessionToken = await sessionFor(4212);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -1),
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/habits?from=${addDays(today, -1)}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const payload = (await response.json()) as {
      data: {
        habits: {
          habitId: number;
          name: string;
          completions: number;
          scheduled: number;
          percentage: number;
        }[];
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.habits).toEqual([
      {
        habitId,
        name: "Ler",
        icon: null,
        categoryId: 1,
        categoryCode: expect.any(String),
        categoryName: expect.any(String),
        completions: 1,
        scheduled: 2,
        percentage: 50,
      },
    ]);
  });

  it("detalha o desempenho por categoria", async () => {
    const sessionToken = await sessionFor(4213);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Correr",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/categories?from=${today}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const payload = (await response.json()) as {
      data: {
        categories: {
          categoryId: number;
          completions: number;
          scheduled: number;
          percentage: number;
        }[];
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.categories).toHaveLength(1);
    expect(payload.data.categories[0]).toMatchObject({
      categoryId: 1,
      completions: 1,
      scheduled: 1,
      percentage: 100,
    });
  });

  it("agrupa por semana e por mês", async () => {
    const sessionToken = await sessionFor(4214);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Estudar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -6),
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const weekly = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/weekly?from=${addDays(today, -6)}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const weeklyPayload = (await weekly.json()) as {
      data: { weeks: { period: string; completions: number }[] };
    };

    expect(weekly.status).toBe(200);
    expect(weeklyPayload.data.weeks.length).toBeGreaterThanOrEqual(2);
    expect(
      weeklyPayload.data.weeks.reduce(
        (total, week) => total + week.completions,
        0,
      ),
    ).toBe(1);

    const monthly = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/monthly?from=${addDays(today, -6)}&to=${today}`,
        { sessionToken },
      ),
      testEnv,
    );
    const monthlyPayload = (await monthly.json()) as {
      data: { months: { period: string; completions: number }[] };
    };

    expect(monthly.status).toBe(200);
    expect(monthlyPayload.data.months.length).toBeGreaterThanOrEqual(1);
    expect(
      monthlyPayload.data.months.reduce(
        (total, month) => total + month.completions,
        0,
      ),
    ).toBe(1);
  });

  it("devolve a evolução diária", async () => {
    const sessionToken = await sessionFor(4215);
    const today = getTodayIso();
    const habitId = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(today, -2),
    });

    await putLog(sessionToken, habitId, today, "DONE");

    const response = await worker.fetch(
      apiRequest(
        `/api/v1/analytics/daily?from=${addDays(today, -2)}&to=${today}`,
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
        }[];
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.days).toHaveLength(3);
    expect(payload.data.days[2]).toMatchObject({
      date: today,
      completed: 1,
      scheduled: 1,
      percentage: 100,
      isComplete: true,
    });
  });

  it("não expõe indicadores de outro usuário", async () => {
    const sessionA = await sessionFor(4216);
    const sessionB = await sessionFor(4217);
    const today = getTodayIso();
    const habitId = await createHabit(sessionA, {
      name: "Privado",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: today,
    });

    await putLog(sessionA, habitId, today, "DONE");

    const result = await overview(sessionB, "all");

    expect(result.totalCompletions).toBe(0);
    expect(result.totalScheduled).toBe(0);
    expect(result.points).toBe(0);
  });

  it("exige autenticação nos endpoints de analytics", async () => {
    const response = await worker.fetch(
      apiRequest("/api/v1/analytics/overview"),
      testEnv,
    );

    expect(response.status).toBe(401);
  });
});

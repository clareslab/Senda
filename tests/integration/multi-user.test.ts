import { describe, expect, it } from "vitest";

import { addDays, getTodayIso } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface HabitPayload {
  id: number;
  name: string;
}

interface GoalPayload {
  id: number;
  title: string;
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Multi" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

async function createHabit(
  sessionToken: string,
  name: string,
  startDate: string,
): Promise<HabitPayload> {
  const response = await worker.fetch(
    apiRequest("/api/v1/habits", {
      method: "POST",
      sessionToken,
      body: {
        name,
        categoryId: 1,
        frequencyType: "DAILY",
        startDate,
      },
    }),
    testEnv,
  );
  const payload = (await response.json()) as {
    success: boolean;
    data: { habit: HabitPayload };
  };

  if (!payload.success) {
    throw new Error("hábito de teste não criado");
  }

  return payload.data.habit;
}

async function createGoal(
  sessionToken: string,
  title: string,
  periodStart: string,
): Promise<GoalPayload> {
  const response = await worker.fetch(
    apiRequest("/api/v1/goals", {
      method: "POST",
      sessionToken,
      body: {
        title,
        goalType: "WEEKLY",
        habitId: null,
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart,
        periodEnd: periodStart,
      },
    }),
    testEnv,
  );
  const payload = (await response.json()) as {
    success: boolean;
    data: { goal: GoalPayload };
  };

  if (!payload.success) {
    throw new Error("meta de teste não criada");
  }

  return payload.data.goal;
}

describe("isolamento entre usuarios", () => {
  it("mantem habitos, registros, metas e indicadores separados", async () => {
    const sessionA = await sessionFor(5101);
    const sessionB = await sessionFor(5102);
    const today = getTodayIso();
    const habitA = await createHabit(sessionA, "Hábito A", today);
    const habitB = await createHabit(sessionB, "Hábito B", today);
    const goalA = await createGoal(sessionA, "Meta A", today);

    await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}/logs/${today}`, {
        method: "PUT",
        sessionToken: sessionA,
        body: { status: "DONE" },
      }),
      testEnv,
    );

    const habitsA = await worker.fetch(
      apiRequest("/api/v1/habits", { sessionToken: sessionA }),
      testEnv,
    );
    const habitsB = await worker.fetch(
      apiRequest("/api/v1/habits", { sessionToken: sessionB }),
      testEnv,
    );
    const habitsAPayload = (await habitsA.json()) as {
      data: { habits: { id: number; name: string }[] };
    };
    const habitsBPayload = (await habitsB.json()) as {
      data: { habits: { id: number; name: string }[] };
    };

    expect(habitsAPayload.data.habits.map((habit) => habit.name)).toEqual([
      "Hábito A",
    ]);
    expect(habitsBPayload.data.habits.map((habit) => habit.name)).toEqual([
      "Hábito B",
    ]);

    const logsA = await worker.fetch(
      apiRequest("/api/v1/logs", { sessionToken: sessionA }),
      testEnv,
    );
    const logsAPayload = (await logsA.json()) as {
      data: { logs: { habitId: number }[] };
    };

    expect(logsAPayload.data.logs).toEqual([
      expect.objectContaining({ habitId: habitA.id }),
    ]);

    const goalsA = await worker.fetch(
      apiRequest("/api/v1/goals", { sessionToken: sessionA }),
      testEnv,
    );
    const goalsB = await worker.fetch(
      apiRequest("/api/v1/goals", { sessionToken: sessionB }),
      testEnv,
    );
    const goalsAPayload = (await goalsA.json()) as {
      data: { goals: { id: number; title: string }[] };
    };
    const goalsBPayload = (await goalsB.json()) as {
      data: { goals: { id: number; title: string }[] };
    };

    expect(goalsAPayload.data.goals.map((goal) => goal.title)).toEqual([
      "Meta A",
    ]);
    expect(goalsBPayload.data.goals).toEqual([]);

    const summaryA = await worker.fetch(
      apiRequest("/api/v1/gamification/summary", { sessionToken: sessionA }),
      testEnv,
    );
    const summaryB = await worker.fetch(
      apiRequest("/api/v1/gamification/summary", { sessionToken: sessionB }),
      testEnv,
    );
    const summaryAPayload = (await summaryA.json()) as {
      data: { summary: { points: number; completedDays: number } };
    };
    const summaryBPayload = (await summaryB.json()) as {
      data: { summary: { points: number; completedDays: number } };
    };

    expect(summaryAPayload.data.summary.points).toBeGreaterThan(0);
    expect(summaryAPayload.data.summary.completedDays).toBe(1);
    expect(summaryBPayload.data.summary.points).toBe(0);
    expect(summaryBPayload.data.summary.completedDays).toBe(0);

    const overviewA = await worker.fetch(
      apiRequest("/api/v1/analytics/overview?period=all", {
        sessionToken: sessionA,
      }),
      testEnv,
    );
    const overviewB = await worker.fetch(
      apiRequest("/api/v1/analytics/overview?period=all", {
        sessionToken: sessionB,
      }),
      testEnv,
    );
    const overviewAPayload = (await overviewA.json()) as {
      data: { overview: { totalCompletions: number } };
    };
    const overviewBPayload = (await overviewB.json()) as {
      data: { overview: { totalCompletions: number } };
    };

    expect(overviewAPayload.data.overview.totalCompletions).toBe(1);
    expect(overviewBPayload.data.overview.totalCompletions).toBe(0);

    expect(goalA.id).toBeGreaterThan(0);
    expect(habitB.id).not.toBe(habitA.id);
  });

  it("recusa leitura, edicao e exclusao de recursos de outro usuario", async () => {
    const sessionA = await sessionFor(5103);
    const sessionB = await sessionFor(5104);
    const today = getTodayIso();
    const habitA = await createHabit(sessionA, "Privado A", today);
    const goalA = await createGoal(sessionA, "Privada A", today);

    const readHabit = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}`, { sessionToken: sessionB }),
      testEnv,
    );
    const updateHabit = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}`, {
        method: "PATCH",
        sessionToken: sessionB,
        body: { name: "Invadido" },
      }),
      testEnv,
    );
    const archiveHabit = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}`, {
        method: "DELETE",
        sessionToken: sessionB,
      }),
      testEnv,
    );
    const logHabit = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}/logs/${today}`, {
        method: "PUT",
        sessionToken: sessionB,
        body: { status: "DONE" },
      }),
      testEnv,
    );
    const updateGoal = await worker.fetch(
      apiRequest(`/api/v1/goals/${goalA.id}`, {
        method: "PATCH",
        sessionToken: sessionB,
        body: { title: "Invadida" },
      }),
      testEnv,
    );
    const archiveGoal = await worker.fetch(
      apiRequest(`/api/v1/goals/${goalA.id}`, {
        method: "DELETE",
        sessionToken: sessionB,
      }),
      testEnv,
    );

    expect(readHabit.status).toBe(404);
    expect(updateHabit.status).toBe(404);
    expect(archiveHabit.status).toBe(404);
    expect(logHabit.status).toBe(404);
    expect(updateGoal.status).toBe(404);
    expect(archiveGoal.status).toBe(404);

    const habitsA = await worker.fetch(
      apiRequest("/api/v1/habits", { sessionToken: sessionA }),
      testEnv,
    );
    const habitsAPayload = (await habitsA.json()) as {
      data: { habits: { name: string; active: boolean }[] };
    };

    expect(habitsAPayload.data.habits[0]).toMatchObject({
      name: "Privado A",
      active: true,
    });
  });

  it("nao compartilha preferencias de notificacao", async () => {
    const sessionA = await sessionFor(5105);
    const sessionB = await sessionFor(5106);

    await worker.fetch(
      apiRequest("/api/v1/notifications/settings", {
        method: "PUT",
        sessionToken: sessionA,
        body: { primaryTime: "14:00" },
      }),
      testEnv,
    );

    const settingsB = await worker.fetch(
      apiRequest("/api/v1/notifications/settings", { sessionToken: sessionB }),
      testEnv,
    );
    const payload = (await settingsB.json()) as {
      data: { settings: { primaryTime: string } };
    };

    expect(payload.data.settings.primaryTime).toBe("20:00");
  });

  it("nao mistura registros no calendario de cada usuario", async () => {
    const sessionA = await sessionFor(5107);
    const sessionB = await sessionFor(5108);
    const today = getTodayIso();
    const habitA = await createHabit(sessionA, "Somente A", today);

    await worker.fetch(
      apiRequest(`/api/v1/habits/${habitA.id}/logs/${today}`, {
        method: "PUT",
        sessionToken: sessionA,
        body: { status: "DONE" },
      }),
      testEnv,
    );

    const calendarB = await worker.fetch(
      apiRequest(
        `/api/v1/calendar?from=${addDays(today, -1)}&to=${today}`,
        { sessionToken: sessionB },
      ),
      testEnv,
    );
    const payload = (await calendarB.json()) as {
      data: { days: { scheduled: number; completed: number }[] };
    };

    expect(
      payload.data.days.every((day) => day.scheduled === 0),
    ).toBe(true);
  });
});

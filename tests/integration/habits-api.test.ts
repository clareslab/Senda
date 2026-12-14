import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { addDays } from "../../shared/lib/dates";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface HabitPayload {
  id: number;
  name: string;
  description: string | null;
  icon: string | null;
  categoryId: number;
  categoryCode: string;
  frequencyType: string;
  weekdays: number[];
  weeklyTarget: number | null;
  active: boolean;
  startDate: string;
  endDate: string | null;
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
): Promise<Response> {
  return worker.fetch(
    apiRequest("/api/v1/habits", { method: "POST", sessionToken, body }),
    testEnv,
  );
}

async function listHabits(
  sessionToken: string,
  query = "",
): Promise<{ status: number; body: { data: { habits: HabitPayload[] } } }> {
  const response = await worker.fetch(
    apiRequest(`/api/v1/habits${query}`, { sessionToken }),
    testEnv,
  );

  return {
    status: response.status,
    body: (await response.json()) as { data: { habits: HabitPayload[] } },
  };
}

describe("API de hábitos", () => {
  it("cria um hábito e devolve o estado atual", async () => {
    const sessionToken = await sessionFor(3001);
    const response = await createHabit(sessionToken, {
      name: "Caminhar",
      description: "Trinta minutos",
      icon: "🚶",
      categoryId: 2,
      frequencyType: "WEEKDAYS",
      weekdays: [1, 3, 5],
    });

    expect(response.status).toBe(201);

    const payload = (await response.json()) as {
      success: boolean;
      data: { habit: HabitPayload };
    };

    expect(payload.success).toBe(true);
    expect(payload.data.habit).toMatchObject({
      name: "Caminhar",
      frequencyType: "WEEKDAYS",
      weekdays: [1, 3, 5],
      active: true,
      weeklyTarget: null,
      endDate: null,
    });
  });

  it("recusa categoria inexistente", async () => {
    const sessionToken = await sessionFor(3002);
    const response = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 9999,
      frequencyType: "DAILY",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "CATEGORY_NOT_FOUND" },
    });
  });

  it("recusa payload inválido", async () => {
    const sessionToken = await sessionFor(3003);
    const response = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "WEEKDAYS",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR" },
    });
  });

  it("exige autenticação para criar hábitos", async () => {
    const response = await createHabit("", {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "AUTH_REQUIRED" },
    });
  });

  it("lista apenas os hábitos do usuário autenticado", async () => {
    const sessionA = await sessionFor(3004);
    const sessionB = await sessionFor(3005);

    await createHabit(sessionA, {
      name: "Hábito de A",
      categoryId: 1,
      frequencyType: "DAILY",
    });
    await createHabit(sessionB, {
      name: "Hábito de B",
      categoryId: 1,
      frequencyType: "DAILY",
    });

    const listA = await listHabits(sessionA);
    const listB = await listHabits(sessionB);

    expect(listA.body.data.habits.map((habit) => habit.name)).toEqual([
      "Hábito de A",
    ]);
    expect(listB.body.data.habits.map((habit) => habit.name)).toEqual([
      "Hábito de B",
    ]);
  });

  it("não expõe hábito de outro usuário", async () => {
    const sessionA = await sessionFor(3006);
    const sessionB = await sessionFor(3007);

    const created = await createHabit(sessionA, {
      name: "Privado",
      categoryId: 1,
      frequencyType: "DAILY",
    });
    const payload = (await created.json()) as {
      data: { habit: HabitPayload };
    };

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${payload.data.habit.id}`, {
        sessionToken: sessionB,
      }),
      testEnv,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "HABIT_NOT_FOUND" },
    });
  });

  it("atualiza o hábito e registra a vigência da nova frequência", async () => {
    const sessionToken = await sessionFor(3008);
    const created = await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
    });
    const payload = (await created.json()) as {
      data: { habit: HabitPayload };
    };
    const habitId = payload.data.habit.id;
    const startDate = payload.data.habit.startDate;

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitId}`, {
        method: "PATCH",
        sessionToken,
        body: {
          name: "Correr",
          frequencyType: "WEEKLY_TARGET",
          weeklyTarget: 3,
          effectiveFrom: startDate,
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);

    const updated = (await response.json()) as {
      data: { habit: HabitPayload };
    };

    expect(updated.data.habit).toMatchObject({
      name: "Correr",
      frequencyType: "WEEKLY_TARGET",
      weeklyTarget: 3,
      weekdays: [],
    });

    const db = (env as unknown as { DB: D1Database }).DB;
    const history = await db
      .prepare(
        `SELECT frequency_type, weekly_target, valid_from, valid_to
         FROM habit_frequency_history
         WHERE habit_id = ?
         ORDER BY id`,
      )
      .bind(habitId)
      .all<{
        frequency_type: string;
        weekly_target: number | null;
        valid_from: string;
        valid_to: string | null;
      }>();

    expect(history.results).toHaveLength(1);
    expect(history.results[0]).toMatchObject({
      frequency_type: "WEEKLY_TARGET",
      weekly_target: 3,
      valid_from: startDate,
      valid_to: null,
    });
  });

  it("encerra a frequência anterior quando a vigência começa depois", async () => {
    const sessionToken = await sessionFor(3013);
    const created = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
    });
    const payload = (await created.json()) as {
      data: { habit: HabitPayload };
    };
    const habitId = payload.data.habit.id;
    const effectiveFrom = addDays(payload.data.habit.startDate, 1);

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitId}`, {
        method: "PATCH",
        sessionToken,
        body: {
          frequencyType: "WEEKDAYS",
          weekdays: [2, 4],
          effectiveFrom,
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);

    const db = (env as unknown as { DB: D1Database }).DB;
    const history = await db
      .prepare(
        `SELECT frequency_type, valid_from, valid_to
         FROM habit_frequency_history
         WHERE habit_id = ?
         ORDER BY id`,
      )
      .bind(habitId)
      .all<{
        frequency_type: string;
        valid_from: string;
        valid_to: string | null;
      }>();

    expect(history.results).toHaveLength(2);
    expect(history.results[0]).toMatchObject({
      frequency_type: "DAILY",
      valid_to: effectiveFrom,
    });
    expect(history.results[1]).toMatchObject({
      frequency_type: "WEEKDAYS",
      valid_from: effectiveFrom,
      valid_to: null,
    });
  });

  it("arquiva o hábito sem apagá-lo", async () => {
    const sessionToken = await sessionFor(3009);
    const created = await createHabit(sessionToken, {
      name: "Meditar",
      categoryId: 3,
      frequencyType: "DAILY",
    });
    const payload = (await created.json()) as {
      data: { habit: HabitPayload };
    };
    const habitId = payload.data.habit.id;

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitId}`, {
        method: "DELETE",
        sessionToken,
      }),
      testEnv,
    );

    expect(response.status).toBe(200);

    const archived = (await response.json()) as {
      data: { habit: HabitPayload };
    };

    expect(archived.data.habit.active).toBe(false);
    expect(archived.data.habit.endDate).toBeTruthy();

    const active = await listHabits(sessionToken);
    expect(active.body.data.habits).toHaveLength(0);

    const withArchived = await listHabits(sessionToken, "?include_archived=true");
    expect(withArchived.body.data.habits).toHaveLength(1);

    const db = (env as unknown as { DB: D1Database }).DB;
    const row = await db
      .prepare("SELECT COUNT(*) AS total FROM habits WHERE id = ?")
      .bind(habitId)
      .first<{ total: number }>();

    expect(row?.total).toBe(1);
  });

  it("devolve as categorias ativas e a biblioteca do sistema", async () => {
    const sessionToken = await sessionFor(3010);

    const categoriesResponse = await worker.fetch(
      apiRequest("/api/v1/categories", { sessionToken }),
      testEnv,
    );
    const categories = (await categoriesResponse.json()) as {
      data: { categories: { id: number; code: string }[] };
    };

    expect(categoriesResponse.status).toBe(200);
    expect(categories.data.categories).toHaveLength(8);
    expect(categories.data.categories[0].code).toBe("saude");

    const libraryResponse = await worker.fetch(
      apiRequest("/api/v1/habit-library", { sessionToken }),
      testEnv,
    );
    const library = (await libraryResponse.json()) as {
      data: { library: { id: number; weekdays: number[] }[] };
    };

    expect(libraryResponse.status).toBe(200);
    expect(library.data.library).toHaveLength(15);
    expect(
      library.data.library.find((item) => item.weekdays.length > 0)?.weekdays,
    ).toEqual([1, 2, 3, 4, 5]);
  });

  it("substitui a frequência quando a vigência começa no dia do início", async () => {
    const sessionToken = await sessionFor(3012);
    const created = await createHabit(sessionToken, {
      name: "Ler",
      categoryId: 1,
      frequencyType: "DAILY",
    });
    const payload = (await created.json()) as {
      data: { habit: HabitPayload };
    };
    const habitId = payload.data.habit.id;
    const today = payload.data.habit.startDate;

    const response = await worker.fetch(
      apiRequest(`/api/v1/habits/${habitId}`, {
        method: "PATCH",
        sessionToken,
        body: {
          frequencyType: "WEEKDAYS",
          weekdays: [2, 4],
          effectiveFrom: today,
        },
      }),
      testEnv,
    );

    expect(response.status).toBe(200);

    const db = (env as unknown as { DB: D1Database }).DB;
    const history = await db
      .prepare(
        `SELECT frequency_type, valid_from, valid_to
         FROM habit_frequency_history
         WHERE habit_id = ?`,
      )
      .bind(habitId)
      .all<{ frequency_type: string; valid_from: string; valid_to: string | null }>();

    expect(history.results).toHaveLength(1);
    expect(history.results[0]).toMatchObject({
      frequency_type: "WEEKDAYS",
      valid_from: today,
      valid_to: null,
    });
  });

  it("recusa métodos não suportados", async () => {
    const sessionToken = await sessionFor(3011);
    const response = await worker.fetch(
      apiRequest("/api/v1/habits", { method: "PUT", sessionToken }),
      testEnv,
    );

    expect(response.status).toBe(405);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "METHOD_NOT_ALLOWED" },
    });
  });
});

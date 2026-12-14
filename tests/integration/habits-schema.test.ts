import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const db = (env as unknown as { DB: D1Database }).DB;

async function createUser(telegramId: number): Promise<number> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Ana" },
    botToken: TEST_BOT_TOKEN,
  });

  await createTestSession(initData);

  const row = await db
    .prepare("SELECT id FROM users WHERE telegram_id = ?")
    .bind(String(telegramId))
    .first<{ id: number }>();

  if (!row) {
    throw new Error("usuário de teste não criado");
  }

  return row.id;
}

async function insertHabit(
  userId: number,
  overrides: Record<string, unknown> = {},
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO habits (
         user_id, category_id, name, description, icon, frequency_type,
         weekly_target, active, start_date, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      userId,
      overrides.category_id ?? null,
      overrides.name ?? "Caminhar",
      overrides.description ?? null,
      overrides.icon ?? "🚶",
      overrides.frequency_type ?? "DAILY",
      overrides.weekly_target ?? null,
      overrides.active ?? 1,
      overrides.start_date ?? "2026-12-14",
      "2026-12-14T00:00:00.000Z",
      "2026-12-14T00:00:00.000Z",
    )
    .run();
}

describe("Schema de hábitos", () => {
  it("cria as categorias iniciais", async () => {
    const rows = await db
      .prepare("SELECT code, name FROM categories ORDER BY id")
      .all<{ code: string; name: string }>();

    expect(rows.results).toHaveLength(8);
    expect(rows.results.map((row) => row.code)).toEqual([
      "saude",
      "exercicio",
      "mente",
      "aprendizado",
      "financas",
      "casa",
      "social",
      "outros",
    ]);
  });

  it("popula a biblioteca de hábitos com categorias válidas", async () => {
    const rows = await db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM habit_library
         WHERE active = 1
           AND category_id IN (SELECT id FROM categories)`,
      )
      .first<{ total: number }>();

    expect(rows?.total).toBe(15);
  });

  it("recusa frequência inconsistente na inserção", async () => {
    const userId = await createUser(2001);

    await expect(
      insertHabit(userId, { frequency_type: "WEEKLY_TARGET" }),
    ).rejects.toThrow();

    await expect(
      insertHabit(userId, { frequency_type: "DAILY", weekly_target: 3 }),
    ).rejects.toThrow();

    await expect(
      insertHabit(userId, {
        frequency_type: "WEEKLY_TARGET",
        weekly_target: 8,
      }),
    ).rejects.toThrow();
  });

  it("recusa categoria inexistente", async () => {
    const userId = await createUser(2002);

    await expect(insertHabit(userId, { category_id: 9999 })).rejects.toThrow();
  });

  it("recusa duplicidade de dia na grade de frequência", async () => {
    const userId = await createUser(2003);
    await insertHabit(userId, { frequency_type: "WEEKDAYS" });

    const habit = await db
      .prepare("SELECT id FROM habits WHERE user_id = ?")
      .bind(userId)
      .first<{ id: number }>();

    await db
      .prepare("INSERT INTO habit_schedule (habit_id, weekday) VALUES (?, 1)")
      .bind(habit?.id)
      .run();

    await expect(
      db
        .prepare(
          "INSERT INTO habit_schedule (habit_id, weekday) VALUES (?, 1)",
        )
        .bind(habit?.id)
        .run(),
    ).rejects.toThrow();
  });

  it("remove a grade de frequência ao apagar o hábito", async () => {
    const userId = await createUser(2004);
    await insertHabit(userId, { frequency_type: "WEEKDAYS" });

    const habit = await db
      .prepare("SELECT id FROM habits WHERE user_id = ?")
      .bind(userId)
      .first<{ id: number }>();

    await db
      .prepare("INSERT INTO habit_schedule (habit_id, weekday) VALUES (?, 3)")
      .bind(habit?.id)
      .run();

    await db.prepare("DELETE FROM habits WHERE id = ?").bind(habit?.id).run();

    const remaining = await db
      .prepare("SELECT COUNT(*) AS total FROM habit_schedule WHERE habit_id = ?")
      .bind(habit?.id)
      .first<{ total: number }>();

    expect(remaining?.total).toBe(0);
  });
});

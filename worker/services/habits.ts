import type {
  Category,
  CreateHabitPayload,
  Habit,
  HabitFrequencyType,
  HabitLibraryItem,
  UpdateHabitPayload,
} from "../../shared/types/habits";
import { ApiError } from "../lib/errors";

interface HabitRow {
  id: number;
  user_id: number;
  category_id: number | null;
  category_code: string | null;
  category_name: string | null;
  category_icon: string | null;
  name: string;
  description: string | null;
  icon: string | null;
  frequency_type: HabitFrequencyType;
  weekly_target: number | null;
  active: number;
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
}

interface ScheduleRow {
  habit_id: number;
  weekday: number;
}

const HABIT_SELECT = `
  SELECT
    h.id,
    h.user_id,
    h.category_id,
    c.code AS category_code,
    c.name AS category_name,
    c.icon AS category_icon,
    h.name,
    h.description,
    h.icon,
    h.frequency_type,
    h.weekly_target,
    h.active,
    h.start_date,
    h.end_date,
    h.created_at,
    h.updated_at
  FROM habits h
  LEFT JOIN categories c ON c.id = h.category_id
`;

function parseWeekdays(value: string): number[] {
  try {
    const parsed = JSON.parse(value) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map(Number)
      .filter((day) => Number.isInteger(day) && day >= 1 && day <= 7)
      .sort((first, second) => first - second);
  } catch {
    return [];
  }
}

function toHabit(row: HabitRow, weekdays: number[]): Habit {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    categoryId: row.category_id ?? 0,
    categoryCode: row.category_code ?? "outros",
    categoryName: row.category_name ?? "Outros",
    categoryIcon: row.category_icon,
    frequencyType: row.frequency_type,
    weekdays,
    weeklyTarget: row.weekly_target,
    active: row.active === 1,
    startDate: row.start_date,
    endDate: row.end_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function loadWeekdays(
  db: D1Database,
  habitIds: number[],
): Promise<Map<number, number[]>> {
  const schedule = new Map<number, number[]>();

  if (habitIds.length === 0) {
    return schedule;
  }

  const placeholders = habitIds.map(() => "?").join(", ");
  const rows = await db
    .prepare(
      `SELECT habit_id, weekday FROM habit_schedule WHERE habit_id IN (${placeholders}) ORDER BY weekday`,
    )
    .bind(...habitIds)
    .all<ScheduleRow>();

  for (const row of rows.results) {
    const days = schedule.get(row.habit_id) ?? [];
    days.push(row.weekday);
    schedule.set(row.habit_id, days);
  }

  return schedule;
}

export async function listHabits(
  db: D1Database,
  userId: number,
  includeArchived: boolean,
): Promise<Habit[]> {
  const query = includeArchived
    ? `${HABIT_SELECT} WHERE h.user_id = ? ORDER BY h.active DESC, h.name`
    : `${HABIT_SELECT} WHERE h.user_id = ? AND h.active = 1 ORDER BY h.name`;
  const rows = await db.prepare(query).bind(userId).all<HabitRow>();
  const schedule = await loadWeekdays(
    db,
    rows.results.map((row) => row.id),
  );

  return rows.results.map((row) => toHabit(row, schedule.get(row.id) ?? []));
}

export async function findHabitById(
  db: D1Database,
  userId: number,
  habitId: number,
): Promise<Habit | null> {
  const row = await db
    .prepare(`${HABIT_SELECT} WHERE h.user_id = ? AND h.id = ?`)
    .bind(userId, habitId)
    .first<HabitRow>();

  if (!row) {
    return null;
  }

  const schedule = await loadWeekdays(db, [row.id]);

  return toHabit(row, schedule.get(row.id) ?? []);
}

export async function findCategoryById(
  db: D1Database,
  categoryId: number,
): Promise<Category | null> {
  const row = await db
    .prepare(
      "SELECT id, code, name, icon, description FROM categories WHERE id = ? AND active = 1",
    )
    .bind(categoryId)
    .first<{
      id: number;
      code: string;
      name: string;
      icon: string | null;
      description: string | null;
    }>();

  if (!row) {
    return null;
  }

  return row;
}

export async function listCategories(db: D1Database): Promise<Category[]> {
  const rows = await db
    .prepare(
      "SELECT id, code, name, icon, description FROM categories WHERE active = 1 ORDER BY id",
    )
    .all<{
      id: number;
      code: string;
      name: string;
      icon: string | null;
      description: string | null;
    }>();

  return rows.results;
}

export async function listHabitLibrary(
  db: D1Database,
): Promise<HabitLibraryItem[]> {
  const rows = await db
    .prepare(
      `SELECT
         l.id,
         l.category_id,
         c.code AS category_code,
         c.name AS category_name,
         c.icon AS category_icon,
         l.name,
         l.description,
         l.icon,
         l.frequency_type,
         l.weekly_target,
         l.weekdays
       FROM habit_library l
       JOIN categories c ON c.id = l.category_id
       WHERE l.active = 1 AND c.active = 1
       ORDER BY l.category_id, l.sort_order, l.name`,
    )
    .all<{
      id: number;
      category_id: number;
      category_code: string;
      category_name: string;
      category_icon: string | null;
      name: string;
      description: string | null;
      icon: string | null;
      frequency_type: HabitFrequencyType;
      weekly_target: number | null;
      weekdays: string;
    }>();

  return rows.results.map((row) => ({
    id: row.id,
    categoryId: row.category_id,
    categoryCode: row.category_code,
    categoryName: row.category_name,
    categoryIcon: row.category_icon,
    name: row.name,
    description: row.description,
    icon: row.icon,
    frequencyType: row.frequency_type,
    weekdays: parseWeekdays(row.weekdays),
    weeklyTarget: row.weekly_target,
  }));
}

async function assertCategoryExists(
  db: D1Database,
  categoryId: number,
): Promise<void> {
  const category = await findCategoryById(db, categoryId);

  if (!category) {
    throw new ApiError(
      400,
      "CATEGORY_NOT_FOUND",
      "Categoria informada não existe ou está inativa.",
    );
  }
}

async function closeCurrentFrequency(
  db: D1Database,
  habitId: number,
  effectiveFrom: string,
): Promise<void> {
  const current = await db
    .prepare(
      `SELECT id, valid_from
       FROM habit_frequency_history
       WHERE habit_id = ? AND valid_to IS NULL`,
    )
    .bind(habitId)
    .first<{ id: number; valid_from: string }>();

  if (!current) {
    return;
  }

  if (effectiveFrom <= current.valid_from) {
    await db
      .prepare("DELETE FROM habit_frequency_history WHERE id = ?")
      .bind(current.id)
      .run();
    return;
  }

  await db
    .prepare(
      "UPDATE habit_frequency_history SET valid_to = ? WHERE id = ?",
    )
    .bind(effectiveFrom, current.id)
    .run();
}

export async function createHabit(
  db: D1Database,
  userId: number,
  payload: CreateHabitPayload,
): Promise<Habit> {
  await assertCategoryExists(db, payload.categoryId);

  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO habits (
         user_id, category_id, name, description, icon, frequency_type,
         weekly_target, active, start_date, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
       RETURNING id`,
    )
    .bind(
      userId,
      payload.categoryId,
      payload.name,
      payload.description,
      payload.icon,
      payload.frequencyType,
      payload.weeklyTarget,
      payload.startDate,
      now,
      now,
    )
    .first<{ id: number }>();

  if (!result) {
    throw new ApiError(
      500,
      "INTERNAL_ERROR",
      "Não foi possível criar o hábito.",
    );
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO habit_frequency_history (
           habit_id, frequency_type, weekly_target, weekdays, valid_from, created_at
         ) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        result.id,
        payload.frequencyType,
        payload.weeklyTarget,
        JSON.stringify(payload.weekdays),
        payload.startDate,
        now,
      ),
  ];

  for (const weekday of payload.weekdays) {
    statements.push(
      db
        .prepare(
          "INSERT INTO habit_schedule (habit_id, weekday) VALUES (?, ?)",
        )
        .bind(result.id, weekday),
    );
  }

  await db.batch(statements);

  const habit = await findHabitById(db, userId, result.id);

  if (!habit) {
    throw new ApiError(
      500,
      "INTERNAL_ERROR",
      "Não foi possível criar o hábito.",
    );
  }

  return habit;
}

export async function updateHabit(
  db: D1Database,
  userId: number,
  habitId: number,
  payload: UpdateHabitPayload,
): Promise<Habit> {
  const habit = await findHabitById(db, userId, habitId);

  if (!habit) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  if (payload.categoryId !== undefined) {
    await assertCategoryExists(db, payload.categoryId);
  }

  const now = new Date().toISOString();
  const frequencyChanged = payload.frequencyType !== undefined;

  if (frequencyChanged && payload.effectiveFrom && payload.effectiveFrom < habit.startDate) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "effectiveFrom não pode ser anterior ao início do hábito.",
    );
  }

  if (frequencyChanged) {
    const effectiveFrom = payload.effectiveFrom ?? habit.startDate;
    await closeCurrentFrequency(db, habit.id, effectiveFrom);

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `INSERT INTO habit_frequency_history (
             habit_id, frequency_type, weekly_target, weekdays, valid_from, created_at
           ) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          habit.id,
          payload.frequencyType,
          payload.weeklyTarget ?? null,
          JSON.stringify(payload.weekdays ?? []),
          effectiveFrom,
          now,
        ),
      db
        .prepare("DELETE FROM habit_schedule WHERE habit_id = ?")
        .bind(habit.id),
      db
        .prepare(
          `UPDATE habits
           SET frequency_type = ?, weekly_target = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`,
        )
        .bind(
          payload.frequencyType,
          payload.weeklyTarget ?? null,
          now,
          habit.id,
          userId,
        ),
    ];

    for (const weekday of payload.weekdays ?? []) {
      statements.push(
        db
          .prepare(
            "INSERT INTO habit_schedule (habit_id, weekday) VALUES (?, ?)",
          )
          .bind(habit.id, weekday),
      );
    }

    await db.batch(statements);
  }

  const simpleFields: string[] = [];
  const values: (string | number | null)[] = [];

  if (payload.name !== undefined) {
    simpleFields.push("name = ?");
    values.push(payload.name);
  }

  if (payload.description !== undefined) {
    simpleFields.push("description = ?");
    values.push(payload.description);
  }

  if (payload.icon !== undefined) {
    simpleFields.push("icon = ?");
    values.push(payload.icon);
  }

  if (payload.categoryId !== undefined) {
    simpleFields.push("category_id = ?");
    values.push(payload.categoryId);
  }

  if (simpleFields.length > 0) {
    simpleFields.push("updated_at = ?");
    values.push(now);

    await db
      .prepare(
        `UPDATE habits SET ${simpleFields.join(", ")} WHERE id = ? AND user_id = ?`,
      )
      .bind(...values, habit.id, userId)
      .run();
  }

  const updated = await findHabitById(db, userId, habit.id);

  if (!updated) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  return updated;
}

export async function archiveHabit(
  db: D1Database,
  userId: number,
  habitId: number,
  todayIso: string,
): Promise<Habit> {
  const habit = await findHabitById(db, userId, habitId);

  if (!habit) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  if (!habit.active) {
    return habit;
  }

  const now = new Date().toISOString();
  const endDate = todayIso < habit.startDate ? habit.startDate : todayIso;

  await db
    .prepare(
      `UPDATE habits
       SET active = 0, end_date = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .bind(endDate, now, habit.id, userId)
    .run();

  await closeCurrentFrequency(db, habit.id, endDate);

  const archived = await findHabitById(db, userId, habit.id);

  if (!archived) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  return archived;
}

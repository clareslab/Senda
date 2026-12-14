import type {
  Goal,
  GoalPayload,
  GoalPatch,
  GoalStatus,
} from "../../shared/types/goals";
import { calculateGoalProgress } from "../../shared/types/goals";
import { ApiError } from "../lib/errors";
import { listHabits } from "./habits";
import { getScopeStats } from "./analytics";

interface GoalRow {
  id: number;
  user_id: number;
  habit_id: number | null;
  title: string;
  goal_type: Goal["goalType"];
  target_value: number;
  metric: Goal["metric"];
  period_start: string;
  period_end: string;
  active: number;
  created_at: string;
  updated_at: string;
}

const GOAL_COLUMNS = `
  id, user_id, habit_id, title, goal_type, target_value, metric,
  period_start, period_end, active, created_at, updated_at
`;

async function findGoal(
  db: D1Database,
  userId: number,
  goalId: number,
): Promise<GoalRow | null> {
  const row = await db
    .prepare(`SELECT ${GOAL_COLUMNS} FROM goals WHERE id = ? AND user_id = ?`)
    .bind(goalId, userId)
    .first<GoalRow>();

  return row ?? null;
}

async function toGoal(
  db: D1Database,
  row: GoalRow,
  todayIso: string,
): Promise<Goal> {
  const stats = await getScopeStats(
    db,
    row.user_id,
    row.habit_id,
    row.period_start,
    row.period_end,
    todayIso,
  );

  const achieved =
    row.metric === "COMPLETIONS"
      ? stats.completions
      : row.metric === "COMPLETE_DAYS"
        ? stats.completeDays
        : stats.consistency;

  const progress = calculateGoalProgress({
    targetValue: row.target_value,
    metric: row.metric,
    achieved,
    periodEnd: row.period_end,
    todayIso,
    active: row.active === 1,
  });

  return {
    id: row.id,
    title: row.title,
    goalType: row.goal_type,
    habitId: row.habit_id,
    targetValue: row.target_value,
    metric: row.metric,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    active: row.active === 1,
    progress: progress.progress,
    percentage: progress.percentage,
    status: progress.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listGoals(
  db: D1Database,
  userId: number,
  todayIso: string,
): Promise<Goal[]> {
  const rows = await db
    .prepare(
      `SELECT ${GOAL_COLUMNS} FROM goals
       WHERE user_id = ?
       ORDER BY active DESC, period_start DESC, id DESC`,
    )
    .bind(userId)
    .all<GoalRow>();

  const goals: Goal[] = [];

  for (const row of rows.results) {
    goals.push(await toGoal(db, row, todayIso));
  }

  return goals;
}

export async function createGoal(
  db: D1Database,
  userId: number,
  payload: GoalPayload,
  todayIso: string,
): Promise<Goal> {
  if (payload.habitId !== null) {
    const habits = await listHabits(db, userId, true);

    if (!habits.some((habit) => habit.id === payload.habitId)) {
      throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
    }
  }

  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO goals (
         user_id, habit_id, title, goal_type, target_value, metric,
         period_start, period_end, active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(
      userId,
      payload.habitId,
      payload.title,
      payload.goalType,
      payload.targetValue,
      payload.metric,
      payload.periodStart,
      payload.periodEnd,
      now,
      now,
    )
    .run();

  const row = await findGoal(db, userId, Number(result.meta.last_row_id));

  if (!row) {
    throw new ApiError(500, "INTERNAL_ERROR", "Não foi possível criar a meta.");
  }

  return toGoal(db, row, todayIso);
}

export async function updateGoal(
  db: D1Database,
  userId: number,
  goalId: number,
  payload: GoalPayload,
  todayIso: string,
): Promise<Goal> {
  const row = await findGoal(db, userId, goalId);

  if (!row) {
    throw new ApiError(404, "GOAL_NOT_FOUND", "Meta não encontrada.");
  }

  if (payload.habitId !== null && payload.habitId !== row.habit_id) {
    const habits = await listHabits(db, userId, true);

    if (!habits.some((habit) => habit.id === payload.habitId)) {
      throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
    }
  }

  await db
    .prepare(
      `UPDATE goals
       SET title = ?, habit_id = ?, target_value = ?, metric = ?,
           period_start = ?, period_end = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    )
    .bind(
      payload.title,
      payload.habitId,
      payload.targetValue,
      payload.metric,
      payload.periodStart,
      payload.periodEnd,
      new Date().toISOString(),
      goalId,
      userId,
    )
    .run();

  const updated = await findGoal(db, userId, goalId);

  if (!updated) {
    throw new ApiError(500, "INTERNAL_ERROR", "Não foi possível atualizar a meta.");
  }

  return toGoal(db, updated, todayIso);
}

export async function archiveGoal(
  db: D1Database,
  userId: number,
  goalId: number,
  todayIso: string,
): Promise<Goal> {
  const row = await findGoal(db, userId, goalId);

  if (!row) {
    throw new ApiError(404, "GOAL_NOT_FOUND", "Meta não encontrada.");
  }

  await db
    .prepare(
      "UPDATE goals SET active = 0, updated_at = ? WHERE id = ? AND user_id = ?",
    )
    .bind(new Date().toISOString(), goalId, userId)
    .run();

  const archived = await findGoal(db, userId, goalId);

  if (!archived) {
    throw new ApiError(500, "INTERNAL_ERROR", "Não foi possível encerrar a meta.");
  }

  return toGoal(db, archived, todayIso);
}

export function getGoalStatusLabel(status: GoalStatus): string {
  switch (status) {
    case "COMPLETED":
      return "Concluída";
    case "NOT_ACHIEVED":
      return "Não atingida";
    case "CLOSED":
      return "Encerrada";
    case "IN_PROGRESS":
      return "Em andamento";
  }
}

export type { GoalPatch };

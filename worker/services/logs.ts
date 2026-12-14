import type {
  CalendarDay,
  DailyHabitState,
  DailyProgress,
  DailySummary,
} from "../../shared/types/habits";
import type {
  Habit,
  HabitDailyState,
  HabitFrequencyType,
} from "../../shared/types/habits";
import {
  deriveHabitState,
  getWeekCompletionCount,
  isEditableLogDate,
  type HabitLogSnapshot,
  type LogStatus,
} from "../../shared/lib/logs";
import {
  addDays,
  diffDays,
  getIsoWeekday,
  getWeekStartIso,
} from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { listHabits } from "./habits";

interface LogRow {
  id: number;
  habit_id: number;
  user_id: number;
  log_date: string;
  status: LogStatus;
  source: string;
  created_at: string;
  updated_at: string;
}

interface FrequencyRow {
  habit_id: number;
  frequency_type: HabitFrequencyType;
  weekly_target: number | null;
  weekdays: string;
  valid_from: string;
  valid_to: string | null;
}

export interface HabitLogEntry {
  habitId: number;
  habitName: string;
  logDate: string;
  status: LogStatus;
  source: string;
  updatedAt: string;
}

const LOG_COLUMNS = `
  id, habit_id, user_id, log_date, status, source, created_at, updated_at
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

async function listLogsBetween(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
): Promise<LogRow[]> {
  const rows = await db
    .prepare(
      `SELECT ${LOG_COLUMNS}
       FROM habit_logs
       WHERE user_id = ? AND log_date BETWEEN ? AND ?
       ORDER BY log_date, habit_id`,
    )
    .bind(userId, fromIso, toIso)
    .all<LogRow>();

  return rows.results;
}

async function listFrequencyHistory(
  db: D1Database,
  userId: number,
): Promise<FrequencyRow[]> {
  const rows = await db
    .prepare(
      `SELECT f.habit_id, f.frequency_type, f.weekly_target, f.weekdays,
              f.valid_from, f.valid_to
       FROM habit_frequency_history f
       JOIN habits h ON h.id = f.habit_id
       WHERE h.user_id = ?`,
    )
    .bind(userId)
    .all<FrequencyRow>();

  return rows.results;
}

function findConfiguration(
  history: FrequencyRow[],
  habitId: number,
  dateIso: string,
): FrequencyRow | null {
  const candidates = history.filter(
    (row) =>
      row.habit_id === habitId &&
      row.valid_from <= dateIso &&
      (row.valid_to === null || row.valid_to > dateIso),
  );

  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

function toSnapshots(logs: LogRow[]): HabitLogSnapshot[] {
  return logs.map((log) => ({
    habitId: log.habit_id,
    logDate: log.log_date,
    status: log.status,
  }));
}

async function findLog(
  db: D1Database,
  userId: number,
  habitId: number,
  dateIso: string,
): Promise<LogRow | null> {
  const row = await db
    .prepare(
      `SELECT ${LOG_COLUMNS}
       FROM habit_logs
       WHERE user_id = ? AND habit_id = ? AND log_date = ?`,
    )
    .bind(userId, habitId, dateIso)
    .first<LogRow>();

  return row ?? null;
}

function isScheduledOnDate(
  configuration: FrequencyRow,
  weekdays: number[],
  dateIso: string,
  otherCompletions: number,
): boolean {
  switch (configuration.frequency_type) {
    case "DAILY":
      return true;
    case "WEEKDAYS":
      return weekdays.includes(getIsoWeekday(dateIso));
    case "WEEKLY_TARGET":
      return otherCompletions < (configuration.weekly_target ?? 1);
  }
}

export async function listLogs(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
): Promise<HabitLogEntry[]> {
  const logs = await listLogsBetween(db, userId, fromIso, toIso);
  const habits = await listHabits(db, userId, true);
  const names = new Map(habits.map((habit) => [habit.id, habit.name]));

  return logs.map((log) => ({
    habitId: log.habit_id,
    habitName: names.get(log.habit_id) ?? "Hábito",
    logDate: log.log_date,
    status: log.status,
    source: log.source,
    updatedAt: log.updated_at,
  }));
}

export async function upsertLog(
  db: D1Database,
  userId: number,
  habitId: number,
  dateIso: string,
  status: LogStatus,
  todayIso: string,
): Promise<{ status: LogStatus; state: HabitDailyState }> {
  const habits = await listHabits(db, userId, true);
  const habit = habits.find((item) => item.id === habitId);

  if (!habit) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  if (!isEditableLogDate(dateIso, todayIso)) {
    throw new ApiError(
      400,
      "LOG_DATE_NOT_EDITABLE",
      "Só é possível registrar hoje e os seis dias anteriores.",
    );
  }

  const history = await listFrequencyHistory(db, userId);
  const configuration = findConfiguration(history, habitId, dateIso);

  if (!configuration) {
    throw new ApiError(
      400,
      "HABIT_NOT_APPLICABLE",
      "O hábito não estava previsto nesta data.",
    );
  }

  const weekdays = parseWeekdays(configuration.weekdays);
  const existing = await findLog(db, userId, habitId, dateIso);
  const weekStart = getWeekStartIso(dateIso);
  const weekLogs = await listLogsBetween(db, userId, weekStart, dateIso);
  const snapshots = toSnapshots(weekLogs);
  const weekCompletions = getWeekCompletionCount(snapshots, habitId, dateIso);
  const previousCompleted = existing?.status === "DONE" ? 1 : 0;
  const otherCompletions = weekCompletions - previousCompleted;

  if (!isScheduledOnDate(configuration, weekdays, dateIso, otherCompletions)) {
    throw new ApiError(
      400,
      "HABIT_NOT_APPLICABLE",
      "O hábito não estava previsto nesta data.",
    );
  }

  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO habit_logs (
         habit_id, user_id, log_date, status, source, created_at, updated_at
       ) VALUES (?, ?, ?, ?, 'USER', ?, ?)
       ON CONFLICT(habit_id, log_date) DO UPDATE SET
         status = excluded.status,
         updated_at = excluded.updated_at`,
    )
    .bind(habitId, userId, dateIso, status, now, now)
    .run();

  const updatedCompletions =
    otherCompletions + (status === "DONE" ? 1 : 0);
  const state = deriveHabitState(
    {
      id: habit.id,
      frequencyType: configuration.frequency_type,
      weekdays,
      weeklyTarget: configuration.weekly_target,
      startDate: habit.startDate,
      endDate: habit.endDate,
      active: habit.active,
    },
    dateIso,
    { habitId, logDate: dateIso, status },
    updatedCompletions,
    todayIso,
  );

  return { status, state };
}

export async function deleteLog(
  db: D1Database,
  userId: number,
  habitId: number,
  dateIso: string,
  todayIso: string,
): Promise<{ state: HabitDailyState }> {
  const habits = await listHabits(db, userId, true);
  const habit = habits.find((item) => item.id === habitId);

  if (!habit) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  if (!isEditableLogDate(dateIso, todayIso)) {
    throw new ApiError(
      400,
      "LOG_DATE_NOT_EDITABLE",
      "Só é possível registrar hoje e os seis dias anteriores.",
    );
  }

  await db
    .prepare(
      "DELETE FROM habit_logs WHERE user_id = ? AND habit_id = ? AND log_date = ?",
    )
    .bind(userId, habitId, dateIso)
    .run();

  const history = await listFrequencyHistory(db, userId);
  const configuration = findConfiguration(history, habitId, dateIso);
  const weekdays = configuration ? parseWeekdays(configuration.weekdays) : [];
  const state: HabitDailyState = configuration
    ? deriveHabitState(
        {
          id: habit.id,
          frequencyType: configuration.frequency_type,
          weekdays,
          weeklyTarget: configuration.weekly_target,
          startDate: habit.startDate,
          endDate: habit.endDate,
          active: habit.active,
        },
        dateIso,
        null,
        0,
        todayIso,
      )
    : "NOT_APPLICABLE";

  return { state };
}

function buildDailySummary(
  habits: Habit[],
  history: FrequencyRow[],
  logs: LogRow[],
  dateIso: string,
  todayIso: string,
): DailySummary {
  const snapshots = toSnapshots(logs);
  const canEdit = isEditableLogDate(dateIso, todayIso);

  const dayHabits: DailyHabitState[] = habits.map((habit) => {
    const configuration = findConfiguration(history, habit.id, dateIso);
    const weekdays = configuration ? parseWeekdays(configuration.weekdays) : [];
    const frequencyType: HabitFrequencyType =
      configuration?.frequency_type ?? habit.frequencyType;
    const weeklyTarget = configuration
      ? configuration.weekly_target
      : habit.weeklyTarget;
    const weekCompletions = getWeekCompletionCount(snapshots, habit.id, dateIso);
    const log = logs.find(
      (item) => item.habit_id === habit.id && item.log_date === dateIso,
    );
    const state = deriveHabitState(
      {
        id: habit.id,
        frequencyType,
        weekdays,
        weeklyTarget,
        startDate: habit.startDate,
        endDate: habit.endDate,
        active: habit.active,
      },
      dateIso,
      log
        ? { habitId: habit.id, logDate: log.log_date, status: log.status }
        : null,
      weekCompletions,
      todayIso,
    );

    return {
      habitId: habit.id,
      name: habit.name,
      icon: habit.icon,
      categoryId: habit.categoryId,
      frequencyType,
      state,
      logStatus: log?.status ?? null,
      canEdit,
    };
  });

  const scheduled = dayHabits.filter((habit) => habit.state !== "NOT_APPLICABLE");
  const completed = scheduled.filter((habit) => habit.state === "DONE").length;
  const progress: DailyProgress = {
    completed,
    scheduled: scheduled.length,
    percentage:
      scheduled.length > 0
        ? Math.round((completed / scheduled.length) * 100)
        : 0,
    isComplete: scheduled.length > 0 && completed === scheduled.length,
    isEmpty: scheduled.length === 0,
  };

  return { date: dateIso, habits: dayHabits, progress };
}

export async function getDailySummary(
  db: D1Database,
  userId: number,
  dateIso: string,
  todayIso: string,
): Promise<DailySummary> {
  const habits = await listHabits(db, userId, true);
  const history = await listFrequencyHistory(db, userId);
  const logs = await listLogsBetween(
    db,
    userId,
    getWeekStartIso(dateIso),
    dateIso,
  );

  return buildDailySummary(habits, history, logs, dateIso, todayIso);
}

export interface DailyHabitStates {
  date: string;
  habits: DailyHabitState[];
}

export async function getDailyHabitStates(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<DailyHabitStates[]> {
  const habits = await listHabits(db, userId, true);
  const history = await listFrequencyHistory(db, userId);
  const logs = await listLogsBetween(
    db,
    userId,
    getWeekStartIso(fromIso),
    toIso,
  );
  const totalDays = diffDays(fromIso, toIso);
  const days: DailyHabitStates[] = [];

  for (let offset = 0; offset <= totalDays; offset += 1) {
    const dateIso = addDays(fromIso, offset);
    const summary = buildDailySummary(
      habits,
      history,
      logs,
      dateIso,
      todayIso,
    );

    days.push({ date: dateIso, habits: summary.habits });
  }

  return days;
}

export async function getCalendar(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<CalendarDay[]> {
  const totalDays = diffDays(fromIso, toIso);

  if (totalDays > 366) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "O intervalo não pode passar de 366 dias.",
    );
  }

  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    toIso,
    todayIso,
  );

  return days.map((day) => {
    const scheduled = day.habits.filter(
      (habit) => habit.state !== "NOT_APPLICABLE",
    );
    const completed = scheduled.filter((habit) => habit.state === "DONE").length;

    return {
      date: day.date,
      completed,
      scheduled: scheduled.length,
      percentage:
        scheduled.length > 0
          ? Math.round((completed / scheduled.length) * 100)
          : 0,
      isComplete: scheduled.length > 0 && completed === scheduled.length,
    };
  });
}

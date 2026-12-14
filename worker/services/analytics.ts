import type { DailyHabitState } from "../../shared/types/habits";
import {
  addDays,
  addMonths,
  diffDays,
  getMonthStartIso,
  getWeekStartIso,
} from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { listHabits } from "./habits";
import { getDailyHabitStates } from "./logs";

export type AnalyticsPeriod = "week" | "month" | "all";

export interface AnalyticsRange {
  from: string;
  to: string;
}

export interface ScopeStats {
  completions: number;
  completeDays: number;
  scheduled: number;
  consistency: number;
}

export interface DailyAnalytics {
  date: string;
  completed: number;
  scheduled: number;
  percentage: number;
  isComplete: boolean;
}

export interface HabitPerformance {
  habitId: number;
  name: string;
  icon: string | null;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  completions: number;
  scheduled: number;
  percentage: number;
}

export interface CategoryPerformance {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  icon: string | null;
  completions: number;
  scheduled: number;
  percentage: number;
}

export interface PeriodAnalytics {
  period: string;
  from: string;
  to: string;
  completions: number;
  completeDays: number;
  scheduled: number;
  percentage: number;
}

export interface AnalyticsOverview extends AnalyticsRange {
  period: AnalyticsPeriod;
  totalCompletions: number;
  totalScheduled: number;
  completeDays: number;
  consistency: number;
  activeDays: number;
}

function percentageOf(completed: number, scheduled: number): number {
  if (scheduled <= 0) {
    return 0;
  }

  return Math.round((completed / scheduled) * 100);
}

function summarize(
  days: { date: string; habits: DailyHabitState[] }[],
  habitId: number | null,
): ScopeStats {
  let completions = 0;
  let scheduled = 0;
  let completeDays = 0;

  for (const day of days) {
    const scoped = day.habits.filter(
      (habit) => habitId === null || habit.habitId === habitId,
    );
    const applicable = scoped.filter(
      (habit) => habit.state !== "NOT_APPLICABLE",
    );
    const done = applicable.filter((habit) => habit.state === "DONE").length;

    completions += done;
    scheduled += applicable.length;

    if (habitId === null) {
      if (applicable.length > 0 && done === applicable.length) {
        completeDays += 1;
      }
      continue;
    }

    if (done > 0 && done === applicable.length) {
      completeDays += 1;
    }
  }

  return {
    completions,
    completeDays,
    scheduled,
    consistency: percentageOf(completions, scheduled),
  };
}

export async function getScopeStats(
  db: D1Database,
  userId: number,
  habitId: number | null,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<ScopeStats> {
  const effectiveTo = toIso < todayIso ? toIso : todayIso;

  if (effectiveTo < fromIso) {
    return { completions: 0, completeDays: 0, scheduled: 0, consistency: 0 };
  }

  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    effectiveTo,
    todayIso,
  );

  return summarize(days, habitId);
}

async function getEarliestHabitDate(
  db: D1Database,
  userId: number,
): Promise<string | null> {
  const habits = await listHabits(db, userId, true);

  if (habits.length === 0) {
    return null;
  }

  return habits
    .map((habit) => habit.startDate)
    .sort((left, right) => left.localeCompare(right))[0];
}

export async function getAnalyticsRange(
  db: D1Database,
  userId: number,
  period: AnalyticsPeriod,
  todayIso: string,
): Promise<AnalyticsRange> {
  if (period === "week") {
    return { from: getWeekStartIso(todayIso), to: todayIso };
  }

  if (period === "month") {
    return { from: getMonthStartIso(todayIso), to: todayIso };
  }

  const earliest = await getEarliestHabitDate(db, userId);

  return { from: earliest ?? todayIso, to: todayIso };
}

export async function getAnalyticsOverview(
  db: D1Database,
  userId: number,
  period: AnalyticsPeriod,
  todayIso: string,
): Promise<AnalyticsOverview> {
  const range = await getAnalyticsRange(db, userId, period, todayIso);
  const stats = await getScopeStats(
    db,
    userId,
    null,
    range.from,
    range.to,
    todayIso,
  );
  const days = await getDailyHabitStates(
    db,
    userId,
    range.from,
    range.to,
    todayIso,
  );
  const activeDays = days.filter((day) =>
    day.habits.some((habit) => habit.state !== "NOT_APPLICABLE"),
  ).length;

  return {
    period,
    from: range.from,
    to: range.to,
    totalCompletions: stats.completions,
    totalScheduled: stats.scheduled,
    completeDays: stats.completeDays,
    consistency: stats.consistency,
    activeDays,
  };
}

export async function getDailyAnalytics(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<DailyAnalytics[]> {
  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    toIso,
    todayIso,
  );

  return days.map((day) => {
    const applicable = day.habits.filter(
      (habit) => habit.state !== "NOT_APPLICABLE",
    );
    const completed = applicable.filter(
      (habit) => habit.state === "DONE",
    ).length;

    return {
      date: day.date,
      completed,
      scheduled: applicable.length,
      percentage: percentageOf(completed, applicable.length),
      isComplete:
        applicable.length > 0 && completed === applicable.length,
    };
  });
}

export async function getHabitAnalytics(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<HabitPerformance[]> {
  const habits = await listHabits(db, userId, true);
  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    toIso,
    todayIso,
  );
  const performance = new Map<
    number,
    { completions: number; scheduled: number }
  >();

  for (const habit of habits) {
    performance.set(habit.id, { completions: 0, scheduled: 0 });
  }

  for (const day of days) {
    for (const habit of day.habits) {
      const entry = performance.get(habit.habitId);

      if (!entry || habit.state === "NOT_APPLICABLE") {
        continue;
      }

      entry.scheduled += 1;

      if (habit.state === "DONE") {
        entry.completions += 1;
      }
    }
  }

  return habits
    .map((habit) => {
      const entry = performance.get(habit.id) ?? {
        completions: 0,
        scheduled: 0,
      };

      return {
        habitId: habit.id,
        name: habit.name,
        icon: habit.icon,
        categoryId: habit.categoryId,
        categoryCode: habit.categoryCode,
        categoryName: habit.categoryName,
        completions: entry.completions,
        scheduled: entry.scheduled,
        percentage: percentageOf(entry.completions, entry.scheduled),
      };
    })
    .filter((habit) => habit.scheduled > 0);
}

export async function getCategoryAnalytics(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
): Promise<CategoryPerformance[]> {
  const habits = await listHabits(db, userId, true);
  const categoryByHabit = new Map(
    habits.map((habit) => [habit.id, habit.categoryId]),
  );
  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    toIso,
    todayIso,
  );
  const performance = new Map<
    number,
    { completions: number; scheduled: number }
  >();

  for (const habit of habits) {
    performance.set(habit.categoryId, { completions: 0, scheduled: 0 });
  }

  for (const day of days) {
    for (const habit of day.habits) {
      if (habit.state === "NOT_APPLICABLE") {
        continue;
      }

      const categoryId = categoryByHabit.get(habit.habitId);

      if (categoryId === undefined) {
        continue;
      }

      const entry = performance.get(categoryId);

      if (!entry) {
        continue;
      }

      entry.scheduled += 1;

      if (habit.state === "DONE") {
        entry.completions += 1;
      }
    }
  }

  return habits
    .map((habit) => ({
      categoryId: habit.categoryId,
      categoryCode: habit.categoryCode,
      categoryName: habit.categoryName,
      icon: habit.categoryIcon,
      performance: performance.get(habit.categoryId),
    }))
    .filter(
      (entry): entry is {
        categoryId: number;
        categoryCode: string;
        categoryName: string;
        icon: string | null;
        performance: { completions: number; scheduled: number };
      } => entry.performance !== undefined,
    )
    .map((entry) => ({
      categoryId: entry.categoryId,
      categoryCode: entry.categoryCode,
      categoryName: entry.categoryName,
      icon: entry.icon,
      completions: entry.performance.completions,
      scheduled: entry.performance.scheduled,
      percentage: percentageOf(
        entry.performance.completions,
        entry.performance.scheduled,
      ),
    }))
    .filter(
      (entry, index, list) =>
        list.findIndex((item) => item.categoryId === entry.categoryId) === index,
    );
}

function buildPeriods(
  fromIso: string,
  toIso: string,
  bucket: "week" | "month",
): { period: string; from: string; to: string }[] {
  const periods: { period: string; from: string; to: string }[] = [];

  if (bucket === "week") {
    let cursor = getWeekStartIso(fromIso);

    while (cursor <= toIso) {
      const end = addDays(cursor, 6);
      periods.push({
        period: cursor,
        from: cursor,
        to: end < toIso ? end : toIso,
      });
      cursor = addDays(cursor, 7);
    }

    return periods;
  }

  let cursor = `${fromIso.slice(0, 7)}-01`;

  while (cursor <= toIso) {
    const nextMonth = `${addMonths(cursor, 1).slice(0, 7)}-01`;
    const end = addDays(nextMonth, -1);
    periods.push({
      period: cursor.slice(0, 7),
      from: cursor,
      to: end < toIso ? end : toIso,
    });
    cursor = nextMonth;
  }

  return periods;
}

export async function getPeriodAnalytics(
  db: D1Database,
  userId: number,
  fromIso: string,
  toIso: string,
  todayIso: string,
  bucket: "week" | "month",
): Promise<PeriodAnalytics[]> {
  const days = await getDailyHabitStates(
    db,
    userId,
    fromIso,
    toIso,
    todayIso,
  );
  const byDate = new Map(days.map((day) => [day.date, day]));
  const periods = buildPeriods(fromIso, toIso, bucket);

  return periods.map((period) => {
    let completions = 0;
    let scheduled = 0;
    let completeDays = 0;
    let cursor = period.from;

    while (cursor <= period.to) {
      const day = byDate.get(cursor);

      if (day) {
        const applicable = day.habits.filter(
          (habit) => habit.state !== "NOT_APPLICABLE",
        );
        const done = applicable.filter(
          (habit) => habit.state === "DONE",
        ).length;

        completions += done;
        scheduled += applicable.length;

        if (applicable.length > 0 && done === applicable.length) {
          completeDays += 1;
        }
      }

      cursor = addDays(cursor, 1);
    }

    return {
      period: period.period,
      from: period.from,
      to: period.to,
      completions,
      completeDays,
      scheduled,
      percentage: percentageOf(completions, scheduled),
    };
  });
}

export function validateAnalyticsRange(
  fromIso: string,
  toIso: string,
): void {
  if (diffDays(fromIso, toIso) < 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "from não pode ser posterior a to.",
    );
  }
}

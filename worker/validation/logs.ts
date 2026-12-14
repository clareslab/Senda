import type { HabitDailyState, HabitFrequencyType } from "../../shared/types/habits";
import type { LogStatus } from "../../shared/lib/logs";
import {
  addDays,
  diffDays,
  getWeekStartIso,
  isValidIsoDate,
} from "../../shared/lib/dates";

export const MAX_RANGE_DAYS = 366;

export interface DateRange {
  from: string;
  to: string;
}

export type RangeResult =
  | { ok: true; value: DateRange }
  | { ok: false; errors: string[] };

export function parseDateRange(
  fromValue: string | null,
  toValue: string | null,
  defaults: DateRange,
): RangeResult {
  const errors: string[] = [];
  const from = fromValue ?? defaults.from;
  const to = toValue ?? defaults.to;

  if (!isValidIsoDate(from)) {
    errors.push("from deve ser uma data válida (YYYY-MM-DD).");
  }

  if (!isValidIsoDate(to)) {
    errors.push("to deve ser uma data válida (YYYY-MM-DD).");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  if (diffDays(from, to) < 0) {
    errors.push("from não pode ser posterior a to.");
    return { ok: false, errors };
  }

  if (diffDays(from, to) > MAX_RANGE_DAYS) {
    errors.push(`O intervalo não pode passar de ${MAX_RANGE_DAYS} dias.`);
    return { ok: false, errors };
  }

  return { ok: true, value: { from, to } };
}

export function parseSingleDate(
  value: string | null,
  fallback: string,
): { ok: true; value: string } | { ok: false; errors: string[] } {
  if (value === null) {
    return { ok: true, value: fallback };
  }

  if (!isValidIsoDate(value)) {
    return {
      ok: false,
      errors: ["date deve ser uma data válida (YYYY-MM-DD)."],
    };
  }

  return { ok: true, value };
}

export function parseLogStatus(value: unknown): LogStatus | null {
  if (value === "DONE" || value === "NOT_DONE") {
    return value;
  }

  return null;
}

export function getDefaultRange(todayIso: string): DateRange {
  return {
    from: addDays(todayIso, -30),
    to: todayIso,
  };
}

export function getDefaultCalendarRange(todayIso: string): DateRange {
  return {
    from: `${todayIso.slice(0, 7)}-01`,
    to: todayIso,
  };
}

export function getWeekRange(dateIso: string): DateRange {
  return {
    from: getWeekStartIso(dateIso),
    to: dateIso,
  };
}

export interface DailyHabitState {
  habitId: number;
  name: string;
  icon: string | null;
  categoryId: number;
  frequencyType: HabitFrequencyType;
  state: HabitDailyState;
  logStatus: LogStatus | null;
  canEdit: boolean;
}

export interface DailyProgress {
  completed: number;
  scheduled: number;
  percentage: number;
  isComplete: boolean;
}

export interface DailySummary {
  date: string;
  habits: DailyHabitState[];
  progress: DailyProgress;
}

export interface CalendarDay {
  date: string;
  completed: number;
  scheduled: number;
  percentage: number;
  isComplete: boolean;
}

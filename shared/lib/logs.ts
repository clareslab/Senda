import type { HabitDailyState, HabitFrequencyType } from "../types/habits";
import { diffDays, getWeekDates, getWeekStartIso } from "./dates";

export type LogStatus = "DONE" | "NOT_DONE";

export const MAX_RETROACTIVE_DAYS = 6;

export interface HabitScheduleSnapshot {
  id: number;
  frequencyType: HabitFrequencyType;
  weekdays: number[];
  weeklyTarget: number | null;
  startDate: string;
  endDate: string | null;
  active: boolean;
}

export interface HabitLogSnapshot {
  habitId: number;
  logDate: string;
  status: LogStatus;
}

export function isEditableLogDate(dateIso: string, todayIso: string): boolean {
  const difference = diffDays(dateIso, todayIso);

  return difference >= 0 && difference <= MAX_RETROACTIVE_DAYS;
}

export function getWeekCompletionCount(
  logs: HabitLogSnapshot[],
  habitId: number,
  dateIso: string,
): number {
  const weekStart = getWeekStartIso(dateIso);

  return logs.filter(
    (log) =>
      log.habitId === habitId &&
      log.status === "DONE" &&
      log.logDate >= weekStart &&
      log.logDate <= dateIso,
  ).length;
}

export function isHabitScheduledOnDateWithCompletions(
  habit: HabitScheduleSnapshot,
  dateIso: string,
  weekCompletions: number,
): boolean {
  if (dateIso < habit.startDate) {
    return false;
  }

  if (habit.endDate && dateIso > habit.endDate) {
    return false;
  }

  switch (habit.frequencyType) {
    case "DAILY":
      return true;
    case "WEEKDAYS": {
      const weekDates = getWeekDates(dateIso);
      const weekdayIndex = weekDates.indexOf(dateIso);

      return weekdayIndex >= 0 && habit.weekdays.includes(weekdayIndex + 1);
    }
    case "WEEKLY_TARGET":
      return weekCompletions < (habit.weeklyTarget ?? 1);
  }
}

export function deriveHabitState(
  habit: HabitScheduleSnapshot,
  dateIso: string,
  log: HabitLogSnapshot | null,
  weekCompletions: number,
  todayIso: string,
): HabitDailyState {
  if (
    !isHabitScheduledOnDateWithCompletions(habit, dateIso, weekCompletions)
  ) {
    return "NOT_APPLICABLE";
  }

  if (log) {
    return log.status === "DONE" ? "DONE" : "NOT_DONE";
  }

  if (diffDays(dateIso, todayIso) > 0) {
    return "UNRECORDED_CLOSED";
  }

  return "PENDING";
}

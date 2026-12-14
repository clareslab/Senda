import type { HabitDailyState, HabitFrequencyType } from "../types/habits";
import { getIsoWeekday } from "./dates";

export interface HabitScheduleInput {
  frequencyType: HabitFrequencyType;
  weekdays: number[];
  weeklyTarget: number | null;
  startDate: string;
  endDate: string | null;
  active: boolean;
}

export function isHabitActiveOnDate(
  habit: HabitScheduleInput,
  dateIso: string,
): boolean {
  if (dateIso < habit.startDate) {
    return false;
  }

  if (habit.endDate && dateIso > habit.endDate) {
    return false;
  }

  return true;
}

export function isHabitScheduledOnDate(
  habit: HabitScheduleInput,
  dateIso: string,
  weekCompletions = 0,
): boolean {
  if (!isHabitActiveOnDate(habit, dateIso)) {
    return false;
  }

  switch (habit.frequencyType) {
    case "DAILY":
      return true;
    case "WEEKDAYS":
      return habit.weekdays.includes(getIsoWeekday(dateIso));
    case "WEEKLY_TARGET":
      return weekCompletions < (habit.weeklyTarget ?? 1);
  }
}

export function getHabitStateForDate(
  habit: HabitScheduleInput,
  dateIso: string,
  weekCompletions = 0,
): HabitDailyState {
  return isHabitScheduledOnDate(habit, dateIso, weekCompletions)
    ? "PENDING"
    : "NOT_APPLICABLE";
}

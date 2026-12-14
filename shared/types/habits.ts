export type HabitFrequencyType = "DAILY" | "WEEKDAYS" | "WEEKLY_TARGET";

export type HabitDailyState =
  | "PENDING"
  | "DONE"
  | "NOT_DONE"
  | "UNRECORDED_CLOSED"
  | "NOT_APPLICABLE";

export interface HabitSummary {
  id: number;
  name: string;
  icon: string | null;
  state: HabitDailyState;
}

export interface HabitStateDescription {
  label: string;
  tone: "neutral" | "success" | "warning" | "danger" | "accent";
}

export interface Habit {
  id: number;
  name: string;
  description: string | null;
  icon: string | null;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  categoryIcon: string | null;
  frequencyType: HabitFrequencyType;
  weekdays: number[];
  weeklyTarget: number | null;
  active: boolean;
  startDate: string;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: number;
  code: string;
  name: string;
  icon: string | null;
  description: string | null;
}

export interface HabitLibraryItem {
  id: number;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  categoryIcon: string | null;
  name: string;
  description: string | null;
  icon: string | null;
  frequencyType: HabitFrequencyType;
  weekdays: number[];
  weeklyTarget: number | null;
}

export interface CreateHabitPayload {
  name: string;
  description: string | null;
  icon: string | null;
  categoryId: number;
  frequencyType: HabitFrequencyType;
  weekdays: number[];
  weeklyTarget: number | null;
  startDate: string;
}

export interface UpdateHabitPayload {
  name?: string;
  description?: string | null;
  icon?: string | null;
  categoryId?: number;
  frequencyType?: HabitFrequencyType;
  weekdays?: number[];
  weeklyTarget?: number | null;
  effectiveFrom?: string;
}

export type LogStatus = "DONE" | "NOT_DONE";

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
  isEmpty: boolean;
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

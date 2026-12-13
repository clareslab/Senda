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

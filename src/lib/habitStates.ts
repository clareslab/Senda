import type {
  HabitDailyState,
  HabitStateDescription,
  HabitSummary,
} from "../../shared/types/habits";

export function describeHabitState(
  state: HabitDailyState,
): HabitStateDescription {
  switch (state) {
    case "DONE":
      return { label: "Realizado", tone: "success" };
    case "NOT_DONE":
      return { label: "Não realizado", tone: "danger" };
    case "PENDING":
      return { label: "Pendente", tone: "warning" };
    case "UNRECORDED_CLOSED":
      return { label: "Sem registro", tone: "neutral" };
    case "NOT_APPLICABLE":
      return { label: "Não previsto", tone: "neutral" };
  }
}

export function countScheduled(habits: HabitSummary[]): number {
  return habits.filter((habit) => habit.state !== "NOT_APPLICABLE").length;
}

export function countCompleted(habits: HabitSummary[]): number {
  return habits.filter((habit) => habit.state === "DONE").length;
}

export function countPending(habits: HabitSummary[]): number {
  return habits.filter((habit) => habit.state === "PENDING").length;
}

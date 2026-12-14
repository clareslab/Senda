import type { DailyHabitState, LogStatus } from "../../shared/types/habits";
import { describeHabitState } from "../lib/habitStates";
import { Badge } from "./ui/Badge";

interface HabitListProps {
  habits: DailyHabitState[];
  pendingHabitId?: number | null;
  onSelect?: (habitId: number) => void;
  onMark?: (habitId: number, status: LogStatus) => void;
  onClear?: (habitId: number) => void;
}

export function HabitList({
  habits,
  pendingHabitId = null,
  onSelect,
  onMark,
  onClear,
}: HabitListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {habits.map((habit) => {
        const description = describeHabitState(habit.state);
        const isPending = pendingHabitId === habit.habitId;

        return (
          <li
            key={habit.habitId}
            className="flex items-center gap-3 rounded-card border border-border/60 bg-surface-elevated px-4 py-3"
          >
            <button
              type="button"
              onClick={() => onSelect?.(habit.habitId)}
              disabled={!onSelect}
              className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
            >
              <span aria-hidden="true" className="text-xl">
                {habit.icon ?? "•"}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-content">
                  {habit.name}
                </span>
                <Badge tone={description.tone}>{description.label}</Badge>
              </span>
            </button>

            {habit.canEdit && onMark ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onMark(habit.habitId, "DONE")}
                  disabled={isPending}
                  aria-label={`Marcar ${habit.name} como realizado`}
                  aria-pressed={habit.logStatus === "DONE"}
                  className={`flex size-9 items-center justify-center rounded-full border text-sm transition-colors ${habit.logStatus === "DONE" ? "border-transparent bg-success text-accent-content" : "border-border/70 text-content-muted"}`}
                >
                  ✓
                </button>
                <button
                  type="button"
                  onClick={() => onMark(habit.habitId, "NOT_DONE")}
                  disabled={isPending}
                  aria-label={`Marcar ${habit.name} como não realizado`}
                  aria-pressed={habit.logStatus === "NOT_DONE"}
                  className={`flex size-9 items-center justify-center rounded-full border text-sm transition-colors ${habit.logStatus === "NOT_DONE" ? "border-transparent bg-danger text-accent-content" : "border-border/70 text-content-muted"}`}
                >
                  ✕
                </button>
                {habit.logStatus && onClear ? (
                  <button
                    type="button"
                    onClick={() => onClear(habit.habitId)}
                    disabled={isPending}
                    aria-label={`Remover registro de ${habit.name}`}
                    className="flex size-9 items-center justify-center rounded-full border border-border/70 text-xs text-content-muted"
                  >
                    ↺
                  </button>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

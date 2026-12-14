import type { HabitSummary } from "../../shared/types/habits";
import { describeHabitState } from "../lib/habitStates";
import { Badge } from "./ui/Badge";

interface HabitListProps {
  habits: HabitSummary[];
  onSelect?: (habitId: number) => void;
}

export function HabitList({ habits, onSelect }: HabitListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {habits.map((habit) => {
        const description = describeHabitState(habit.state);

        return (
          <li key={habit.id}>
            <button
              type="button"
              onClick={() => onSelect?.(habit.id)}
              disabled={!onSelect}
              className="flex w-full items-center justify-between gap-3 rounded-card border border-border/60 bg-surface-elevated px-4 py-3 text-left disabled:cursor-default"
            >
              <span className="flex items-center gap-3">
                <span aria-hidden="true" className="text-xl">
                  {habit.icon ?? "•"}
                </span>
                <span className="text-sm font-medium text-content">
                  {habit.name}
                </span>
              </span>
              <Badge tone={description.tone}>{description.label}</Badge>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

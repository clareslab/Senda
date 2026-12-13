import type { HabitSummary } from "../../shared/types/habits";
import { describeHabitState } from "../lib/habitStates";
import { Badge } from "./ui/Badge";

interface HabitListProps {
  habits: HabitSummary[];
}

export function HabitList({ habits }: HabitListProps) {
  return (
    <ul className="flex flex-col gap-2">
      {habits.map((habit) => {
        const description = describeHabitState(habit.state);

        return (
          <li
            key={habit.id}
            className="flex items-center justify-between gap-3 rounded-card border border-border/60 bg-surface-elevated px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="text-xl">
                {habit.icon ?? "•"}
              </span>
              <span className="text-sm font-medium text-content">
                {habit.name}
              </span>
            </div>
            <Badge tone={description.tone}>{description.label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

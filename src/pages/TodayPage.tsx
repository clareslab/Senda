import { useState } from "react";

import type { HabitSummary } from "../../shared/types/habits";
import { HabitList } from "../components/HabitList";
import { WeekStrip } from "../components/WeekStrip";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ProgressBar } from "../components/ui/ProgressBar";
import { SectionTitle } from "../components/ui/SectionTitle";
import {
  buildWeekStrip,
  formatLongDate,
  getTodayIso,
} from "../lib/dates";
import { countCompleted, countScheduled } from "../lib/habitStates";
import { calculateProgress, formatProgressLabel } from "../lib/progress";

interface TodayPageProps {
  habits?: HabitSummary[];
  todayIso?: string;
}

export function TodayPage({
  habits = [],
  todayIso = getTodayIso(),
}: TodayPageProps) {
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const days = buildWeekStrip(todayIso);
  const progress = calculateProgress(
    countCompleted(habits),
    countScheduled(habits),
  );
  const selectedDay = days.find((day) => day.iso === selectedIso);

  return (
    <>
      <WeekStrip days={days} selectedIso={selectedIso} onSelect={setSelectedIso} />

      <Card>
        <SectionTitle
          title={formatLongDate(selectedIso)}
          {...(selectedDay?.weekdayLong
            ? { description: selectedDay.weekdayLong }
            : {})}
          {...(selectedDay?.isToday
            ? { action: <Badge tone="accent">Hoje</Badge> }
            : {})}
        />
        <div className="mt-4 flex flex-col gap-2">
          <ProgressBar
            percentage={progress.percentage}
            label={formatProgressLabel(progress)}
            tone={progress.isComplete ? "success" : "accent"}
          />
          <div className="flex items-center justify-between text-sm">
            <span className="text-content-muted">
              {formatProgressLabel(progress)}
            </span>
            <span className="font-semibold text-content">
              {progress.percentage}%
            </span>
          </div>
        </div>
      </Card>

      {habits.length > 0 ? (
        <HabitList habits={habits} />
      ) : (
        <EmptyState
          icon="✓"
          title="Nenhum hábito cadastrado"
          description="Crie seu primeiro hábito para acompanhar realizações, sequências e pontos."
        />
      )}
    </>
  );
}

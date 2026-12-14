import { useState } from "react";

import type { Habit } from "../../shared/types/habits";
import { getHabitStateForDate } from "../../shared/lib/habits";
import { HabitEditor } from "../components/HabitEditor";
import { HabitList } from "../components/HabitList";
import { WeekStrip } from "../components/WeekStrip";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ProgressBar } from "../components/ui/ProgressBar";
import { SectionTitle } from "../components/ui/SectionTitle";
import { buildWeekStrip, formatLongDate, getTodayIso } from "../lib/dates";
import { countCompleted, countScheduled } from "../lib/habitStates";
import { calculateProgress, formatProgressLabel } from "../lib/progress";
import { useHabits } from "../hooks/useHabits";

interface TodayPageProps {
  sessionToken: string | null;
}

export function TodayPage({ sessionToken }: TodayPageProps) {
  const [selectedIso, setSelectedIso] = useState(getTodayIso());
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const habitsState = useHabits(sessionToken);
  const days = buildWeekStrip(getTodayIso());
  const selectedDay = days.find((day) => day.iso === selectedIso);

  const dayHabits = habitsState.habits.map((habit) => ({
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    state: getHabitStateForDate(habit, selectedIso),
  }));
  const scheduledHabits = dayHabits.filter(
    (habit) => habit.state !== "NOT_APPLICABLE",
  );
  const progress = calculateProgress(
    countCompleted(scheduledHabits),
    countScheduled(scheduledHabits),
  );

  function openCreate() {
    setEditingHabit(null);
    setIsEditorOpen(true);
  }

  function openEdit(habitId: number) {
    const habit = habitsState.habits.find((item) => item.id === habitId) ?? null;
    setEditingHabit(habit);
    setIsEditorOpen(true);
  }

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

      {habitsState.status === "loading" ? (
        <p className="text-sm text-content-muted">Carregando seus hábitos...</p>
      ) : null}

      {habitsState.status === "error" ? (
        <EmptyState
          icon="⚠️"
          title="Não foi possível carregar seus hábitos"
          description={habitsState.errorMessage ?? "Tente novamente em instantes."}
          action={
            <Button type="button" variant="secondary" onClick={() => void habitsState.reload()}>
              Tentar novamente
            </Button>
          }
        />
      ) : null}

      {habitsState.status === "ready" && habitsState.habits.length === 0 ? (
        <EmptyState
          icon="🌱"
          title="Comece com o primeiro hábito"
          description="Escolha uma sugestão da biblioteca ou crie o seu próprio para acompanhar o dia."
          action={
            <Button type="button" onClick={openCreate}>
              Criar hábito
            </Button>
          }
        />
      ) : null}

      {habitsState.status === "ready" && habitsState.habits.length > 0 ? (
        <>
          <SectionTitle
            title="Hábitos do dia"
            description={`${scheduledHabits.length} previstos para esta data`}
            action={
              <Button type="button" variant="ghost" onClick={openCreate}>
                + Novo
              </Button>
            }
          />

          {scheduledHabits.length > 0 ? (
            <HabitList habits={scheduledHabits} onSelect={openEdit} />
          ) : (
            <EmptyState
              icon="🗓️"
              title="Nenhum hábito previsto nesta data"
              description="Escolha outro dia na faixa acima ou ajuste a frequência dos hábitos."
            />
          )}
        </>
      ) : null}

      {isEditorOpen ? (
        <HabitEditor
          habit={editingHabit}
          categories={habitsState.categories}
          library={habitsState.library}
          isSaving={habitsState.isSaving}
          onClose={() => setIsEditorOpen(false)}
          onCreate={habitsState.create}
          onUpdate={habitsState.update}
          onArchive={habitsState.archive}
        />
      ) : null}
    </>
  );
}

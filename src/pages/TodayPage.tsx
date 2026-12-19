import { useState } from "react";

import type { Habit } from "../../shared/types/habits";
import { HabitEditor } from "../components/HabitEditor";
import { HabitList } from "../components/HabitList";
import { WeekStrip } from "../components/WeekStrip";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ProgressBar } from "../components/ui/ProgressBar";
import { SectionTitle } from "../components/ui/SectionTitle";
import { buildWeekStrip, formatLongDate, getTodayIso } from "../../shared/lib/dates";
import { formatProgressLabel } from "../lib/progress";
import type { HabitsContext } from "../hooks/useHabits";
import { useDailySummary } from "../hooks/useDailySummary";

interface TodayPageProps {
  habitsState: HabitsContext;
  sessionToken: string | null;
}

export function TodayPage({ habitsState, sessionToken }: TodayPageProps) {
  const [selectedIso, setSelectedIso] = useState(getTodayIso());
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const dailyState = useDailySummary(sessionToken, selectedIso);
  const days = buildWeekStrip(getTodayIso());
  const selectedDay = days.find((day) => day.iso === selectedIso);
  const summary = dailyState.summary;
  const scheduledHabits =
    summary?.habits.filter((habit) => habit.state !== "NOT_APPLICABLE") ?? [];
  const isPast = selectedIso < getTodayIso();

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
            percentage={summary?.progress.percentage ?? 0}
            label={
              summary
                ? formatProgressLabel(summary.progress)
                : "Carregando progresso"
            }
            tone={summary?.progress.isComplete ? "success" : "accent"}
          />
          <div className="flex items-center justify-between text-sm">
            <span className="text-content-muted">
              {summary
                ? formatProgressLabel(summary.progress)
                : "Carregando..."}
            </span>
            <span className="font-semibold text-content">
              {summary?.progress.percentage ?? 0}%
            </span>
          </div>
        </div>
        {isPast ? (
          <p className="mt-3 text-xs text-content-muted">
            Você pode corrigir este dia e os cinco anteriores.
          </p>
        ) : null}
      </Card>

      {dailyState.status === "loading" ? (
        <p className="text-sm text-content-muted">Carregando o dia...</p>
      ) : null}

      {dailyState.status === "error" ? (
        <EmptyState
          icon="⚠️"
          title="Não foi possível carregar o dia"
          description={dailyState.errorMessage ?? "Tente novamente em instantes."}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => void dailyState.reload()}
            >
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
            <HabitList
              habits={scheduledHabits}
              pendingHabitId={dailyState.pendingHabitId}
              onSelect={openEdit}
              onMark={(habitId, status) => {
                void dailyState.mark(habitId, status);
              }}
              onClear={(habitId) => {
                void dailyState.clear(habitId);
              }}
            />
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

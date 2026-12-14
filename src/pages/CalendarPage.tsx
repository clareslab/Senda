import { useState } from "react";

import type { CalendarDay } from "../../shared/types/habits";
import {
  addMonths,
  buildMonthMatrix,
  formatMonthYear,
  getTodayIso,
} from "../lib/dates";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { SectionTitle } from "../components/ui/SectionTitle";
import { useCalendar } from "../hooks/useCalendar";

const WEEKDAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

interface CalendarPageProps {
  sessionToken: string | null;
}

function getDayTone(day: CalendarDay | undefined): string {
  if (!day || day.scheduled === 0) {
    return "bg-surface text-content-muted";
  }

  if (day.isComplete) {
    return "bg-success text-accent-content";
  }

  if (day.completed > 0) {
    return "bg-accent/20 text-content";
  }

  return "bg-surface-elevated text-content-muted";
}

export function CalendarPage({ sessionToken }: CalendarPageProps) {
  const [monthIso, setMonthIso] = useState(getTodayIso());
  const calendarState = useCalendar(sessionToken, monthIso);
  const weeks = buildMonthMatrix(monthIso);
  const daysByDate = new Map(
    calendarState.days.map((day) => [day.date, day] as const),
  );
  const completedDays = calendarState.days.filter((day) => day.isComplete).length;
  const scheduledDays = calendarState.days.filter(
    (day) => day.scheduled > 0,
  ).length;
  const totalCompleted = calendarState.days.reduce(
    (total, day) => total + day.completed,
    0,
  );
  const isCurrentMonth = monthIso.slice(0, 7) === getTodayIso().slice(0, 7);

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setMonthIso(addMonths(monthIso, -1))}
            aria-label="Mês anterior"
          >
            ‹
          </Button>
          <h2 className="text-base font-semibold capitalize text-content">
            {formatMonthYear(monthIso)}
          </h2>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setMonthIso(addMonths(monthIso, 1))}
            disabled={isCurrentMonth}
            aria-label="Próximo mês"
          >
            ›
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[0.7rem] font-medium uppercase text-content-muted">
          {WEEKDAY_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>

        <div className="mt-2 flex flex-col gap-1">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 gap-1">
              {week.map((cell, cellIndex) => {
                const day = cell.date
                  ? daysByDate.get(cell.date)
                  : undefined;

                return (
                  <div
                    key={`${weekIndex}-${cellIndex}`}
                    className={`flex h-11 items-center justify-center rounded-control text-sm ${getDayTone(day)} ${cell.date === getTodayIso() ? "ring-1 ring-accent" : ""}`}
                  >
                    {cell.dayNumber ?? ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-xs text-content-muted">
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-full bg-success" /> Dia completo
          </span>
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-full bg-accent/40" /> Parcial
          </span>
          <span className="flex items-center gap-1">
            <span className="size-3 rounded-full bg-surface-elevated" /> Sem
            hábitos previstos
          </span>
        </div>
      </Card>

      {calendarState.status === "loading" ? (
        <p className="text-sm text-content-muted">Carregando o calendário...</p>
      ) : null}

      {calendarState.status === "error" ? (
        <EmptyState
          icon="⚠️"
          title="Não foi possível carregar o calendário"
          description={calendarState.errorMessage ?? "Tente novamente em instantes."}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => void calendarState.reload()}
            >
              Tentar novamente
            </Button>
          }
        />
      ) : null}

      {calendarState.status === "ready" ? (
        <Card>
          <SectionTitle title="Resumo do mês" />
          <dl className="mt-3 flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-content-muted">Dias completos</dt>
              <dd className="font-medium text-content">{completedDays}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-content-muted">Dias com hábitos previstos</dt>
              <dd className="font-medium text-content">{scheduledDays}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-content-muted">Realizações registradas</dt>
              <dd className="font-medium text-content">{totalCompleted}</dd>
            </div>
          </dl>
        </Card>
      ) : null}
    </>
  );
}

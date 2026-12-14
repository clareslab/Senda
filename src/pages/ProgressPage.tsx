import { useState } from "react";

import type { Habit } from "../../shared/types/habits";
import type { PointEventType } from "../../shared/types/gamification";
import type { Goal, GoalStatus } from "../../shared/types/goals";
import { CategoryPerformanceChart } from "../components/charts/CategoryPerformanceChart";
import { DailyEvolutionChart } from "../components/charts/DailyEvolutionChart";
import { HabitPerformanceChart } from "../components/charts/HabitPerformanceChart";
import { PointsEvolutionChart } from "../components/charts/PointsEvolutionChart";
import { WeeklyConsistencyChart } from "../components/charts/WeeklyConsistencyChart";
import { GoalEditor } from "../components/GoalEditor";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ProgressBar } from "../components/ui/ProgressBar";
import { SectionTitle } from "../components/ui/SectionTitle";
import { useAnalytics } from "../hooks/useAnalytics";
import { useGamification } from "../hooks/useGamification";
import { useGoals } from "../hooks/useGoals";

interface ProgressPageProps {
  sessionToken: string | null;
  habits: Habit[];
}

const EVENT_LABELS: Record<PointEventType, string> = {
  HABIT_DONE: "Hábito realizado",
  DAY_COMPLETE: "Dia completo",
  STREAK_7: "Sequência de 7 dias",
  STREAK_30: "Sequência de 30 dias",
};

const PERIOD_OPTIONS: { value: "week" | "month" | "all"; label: string }[] = [
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "all", label: "Tudo" },
];

const GOAL_STATUS: Record<
  GoalStatus,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" }
> = {
  IN_PROGRESS: { label: "Em andamento", tone: "neutral" },
  COMPLETED: { label: "Concluída", tone: "success" },
  NOT_ACHIEVED: { label: "Não atingida", tone: "warning" },
  CLOSED: { label: "Encerrada", tone: "danger" },
};

const GOAL_METRIC_LABELS = {
  COMPLETIONS: "realizações",
  COMPLETE_DAYS: "dias completos",
  PERCENTAGE: "de consistência",
} as const;

function formatEventDate(value: string): string {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

function formatPeriodDate(value: string): string {
  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}

export function ProgressPage({ sessionToken, habits }: ProgressPageProps) {
  const gamification = useGamification(sessionToken);
  const analytics = useAnalytics(sessionToken);
  const goalsState = useGoals(sessionToken);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const isLoading =
    gamification.status === "loading" ||
    analytics.status === "loading" ||
    goalsState.status === "loading";

  if (isLoading) {
    return (
      <Card>
        <p className="text-sm text-content-muted">Carregando sua evolução...</p>
      </Card>
    );
  }

  if (analytics.status === "error") {
    return (
      <Card>
        <SectionTitle title="Sua evolução" />
        <p className="mt-3 text-sm text-danger">
          {analytics.errorMessage ?? "Não foi possível carregar os indicadores."}
        </p>
        <div className="mt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void analytics.reload()}
          >
            Tentar novamente
          </Button>
        </div>
      </Card>
    );
  }

  const overview = analytics.overview;
  const summary = gamification.summary;

  if (!overview || !summary) {
    return (
      <EmptyState
        icon="↗"
        title="Evolução em breve"
        description="Seus pontos, sequências e indicadores aparecem aqui após o primeiro registro."
      />
    );
  }

  const levelSpan =
    summary.nextLevelPoints === null
      ? 1
      : Math.max(1, summary.nextLevelPoints - summary.currentLevelPoints);
  const levelProgress =
    summary.nextLevelPoints === null
      ? 100
      : Math.min(
          100,
          Math.round(
            ((summary.points - summary.currentLevelPoints) / levelSpan) * 100,
          ),
        );
  const unlocked = gamification.achievements.filter(
    (item) => item.unlockedAt !== null,
  );
  const activeGoals = goalsState.goals.filter((goal) => goal.active);
  const closedGoals = goalsState.goals.filter((goal) => !goal.active);

  return (
    <>
      <Card>
        <SectionTitle
          title={`Nível ${summary.level} — ${summary.levelName}`}
          description={
            summary.nextLevelPoints === null
              ? "Você alcançou o nível máximo."
              : `Faltam ${summary.pointsToNextLevel ?? 0} pontos para o próximo nível.`
          }
        />

        <p className="mt-4 text-3xl font-bold tracking-tight text-content">
          {summary.points}
          <span className="ml-2 text-sm font-medium text-content-muted">
            pontos
          </span>
        </p>

        <div className="mt-4">
          <ProgressBar
            percentage={levelProgress}
            label="Progresso para o próximo nível"
            tone="accent"
          />
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Indicadores"
          description={`Período de ${formatPeriodDate(overview.from)} a ${formatPeriodDate(overview.to)}`}
          action={
            <div className="flex gap-1">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => analytics.setPeriod(option.value)}
                  aria-pressed={analytics.period === option.value}
                  className={`rounded-full px-2.5 py-1 text-xs ${analytics.period === option.value ? "bg-accent text-accent-content" : "bg-surface text-content-muted"}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        />

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Realizações</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {overview.totalCompletions}
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Dias completos</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {overview.completeDays}
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Consistência</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {overview.consistency}%
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Sequência atual</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {summary.currentStreak} {summary.currentStreak === 1 ? "dia" : "dias"}
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Recorde</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {summary.bestStreak} {summary.bestStreak === 1 ? "dia" : "dias"}
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Dias com hábitos</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {overview.activeDays}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <SectionTitle
          title="Evolução diária"
          description="Realizações e prevista nos últimos 30 dias"
        />
        <div className="mt-3">
          <DailyEvolutionChart days={analytics.daily} />
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Consistência semanal"
          description="Percentual de conclusão por semana"
        />
        <div className="mt-3">
          <WeeklyConsistencyChart weeks={analytics.weekly} />
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Desempenho por hábito"
          description="Percentual de conclusão nos últimos 30 dias"
        />
        <div className="mt-3">
          {analytics.habits.length > 0 ? (
            <HabitPerformanceChart habits={analytics.habits} />
          ) : (
            <p className="text-sm text-content-muted">
              Nenhum hábito previsto nos últimos 30 dias.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Desempenho por categoria"
          description="Total de realizações por categoria"
        />
        <div className="mt-3">
          {analytics.categories.length > 0 ? (
            <CategoryPerformanceChart categories={analytics.categories} />
          ) : (
            <p className="text-sm text-content-muted">
              Nenhuma categoria com registros no período.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Metas"
          description="Objetivos individuais, semanais e mensais"
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditingGoal(null);
                setIsEditorOpen(true);
              }}
            >
              Nova meta
            </Button>
          }
        />

        {goalsState.errorMessage ? (
          <p className="mt-3 text-sm text-danger">{goalsState.errorMessage}</p>
        ) : null}

        {activeGoals.length === 0 && closedGoals.length === 0 ? (
          <p className="mt-3 text-sm text-content-muted">
            Nenhuma meta ainda. Crie a primeira para acompanhar seu objetivo.
          </p>
        ) : null}

        {activeGoals.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3">
            {activeGoals.map((goal) => {
              const status = GOAL_STATUS[goal.status];

              return (
                <li key={goal.id} className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGoal(goal);
                      setIsEditorOpen(true);
                    }}
                    className="flex items-start justify-between gap-3 text-left"
                  >
                    <span className="flex flex-col">
                      <span className="text-sm font-medium text-content">
                        {goal.title}
                      </span>
                      <span className="text-xs text-content-muted">
                        {goal.targetValue}{" "}
                        {GOAL_METRIC_LABELS[goal.metric]} ·{" "}
                        {formatPeriodDate(goal.periodStart)} a{" "}
                        {formatPeriodDate(goal.periodEnd)}
                      </span>
                    </span>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </button>
                  <ProgressBar
                    percentage={goal.percentage}
                    label={`Progresso da meta ${goal.title}`}
                    tone={goal.status === "COMPLETED" ? "success" : "accent"}
                  />
                  <span className="text-xs text-content-muted">
                    {goal.metric === "PERCENTAGE"
                      ? `${goal.progress}% de ${goal.targetValue}%`
                      : `${goal.progress} de ${goal.targetValue}`}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}

        {closedGoals.length > 0 ? (
          <div className="mt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-content-subtle">
              Histórico
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {closedGoals.map((goal) => (
                <li
                  key={goal.id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-content-muted">{goal.title}</span>
                  <Badge tone={GOAL_STATUS[goal.status].tone}>
                    {GOAL_STATUS[goal.status].label}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>

      <Card>
        <SectionTitle
          title="Evolução da pontuação"
          description="Pontos acumulados por evento"
        />
        <div className="mt-3">
          <PointsEvolutionChart entries={gamification.history} />
        </div>
      </Card>

      <Card>
        <SectionTitle title="Conquistas" />
        {gamification.achievements.length === 0 ? (
          <p className="mt-3 text-sm text-content-muted">
            Nenhuma conquista disponível.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {gamification.achievements.map((achievement) => {
              const isUnlocked = achievement.unlockedAt !== null;

              return (
                <li
                  key={achievement.code}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-content">
                      {achievement.icon ? `${achievement.icon} ` : ""}
                      {achievement.name}
                    </span>
                    <span className="text-xs text-content-muted">
                      {achievement.description}
                    </span>
                  </div>
                  <Badge tone={isUnlocked ? "success" : "neutral"}>
                    {isUnlocked ? "Conquistada" : "Bloqueada"}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-content-muted">
          {unlocked.length}/{gamification.achievements.length} conquistas
          desbloqueadas
        </p>
      </Card>

      <Card>
        <SectionTitle title="Histórico de pontos" />
        {gamification.history.length === 0 ? (
          <p className="mt-3 text-sm text-content-muted">
            Registre um hábito para começar a pontuar.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {gamification.history.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 border-b border-border/40 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-col">
                  <span className="text-sm text-content">
                    {EVENT_LABELS[entry.eventType] ?? entry.description}
                  </span>
                  <span className="text-xs text-content-muted">
                    {formatEventDate(entry.createdAt)}
                  </span>
                </div>
                <span className="text-sm font-semibold text-success">
                  +{entry.points}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isEditorOpen ? (
        <GoalEditor
          goal={editingGoal}
          habits={habits}
          isSaving={goalsState.isSaving}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingGoal(null);
          }}
          onCreate={goalsState.create}
          onUpdate={goalsState.update}
          onArchive={goalsState.archive}
        />
      ) : null}
    </>
  );
}

import type { PointEventType } from "../../shared/types/gamification";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ProgressBar } from "../components/ui/ProgressBar";
import { SectionTitle } from "../components/ui/SectionTitle";
import { useGamification } from "../hooks/useGamification";

interface ProgressPageProps {
  sessionToken: string | null;
}

const EVENT_LABELS: Record<PointEventType, string> = {
  HABIT_DONE: "Hábito realizado",
  DAY_COMPLETE: "Dia completo",
  STREAK_7: "Sequência de 7 dias",
  STREAK_30: "Sequência de 30 dias",
};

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

export function ProgressPage({ sessionToken }: ProgressPageProps) {
  const { status, summary, achievements, history, errorMessage, reload } =
    useGamification(sessionToken);

  if (status === "loading") {
    return (
      <Card>
        <p className="text-sm text-content-muted">Carregando sua evolução...</p>
      </Card>
    );
  }

  if (status === "error") {
    return (
      <Card>
        <SectionTitle title="Sua evolução" />
        <p className="mt-3 text-sm text-danger">
          {errorMessage ?? "Não foi possível carregar sua evolução."}
        </p>
        <div className="mt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void reload()}
          >
            Tentar novamente
          </Button>
        </div>
      </Card>
    );
  }

  if (!summary) {
    return (
      <EmptyState
        icon="↗"
        title="Evolução em breve"
        description="Seus pontos, sequências e conquistas aparecem aqui após o primeiro registro."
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
  const unlocked = achievements.filter((item) => item.unlockedAt !== null);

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
        <SectionTitle title="Sequências" />
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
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
            <dt className="text-content-muted">Dias completos</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {summary.completedDays}
            </dd>
          </div>
          <div className="rounded-control bg-surface px-3 py-3">
            <dt className="text-content-muted">Conquistas</dt>
            <dd className="mt-1 text-xl font-semibold text-content">
              {unlocked.length}/{achievements.length}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <SectionTitle title="Conquistas" />
        {achievements.length === 0 ? (
          <p className="mt-3 text-sm text-content-muted">
            Nenhuma conquista disponível.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {achievements.map((achievement) => {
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
      </Card>

      <Card>
        <SectionTitle title="Histórico de pontos" />
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-content-muted">
            Registre um hábito para começar a pontuar.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {history.map((entry) => (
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
    </>
  );
}

import { useState } from "react";

import type { HabitsContext } from "../hooks/useHabits";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { getTodayIso } from "../lib/dates";

interface OnboardingPageProps {
  habitsState: HabitsContext;
  onComplete: () => void;
  isSubmitting: boolean;
}

const HIGHLIGHTS = [
  {
    title: "Acompanhe o dia",
    description: "Veja seus hábitos previstos e marque o que já concluiu.",
  },
  {
    title: "Ganhe pontos",
    description: "Cada realização vira ponto e ajuda a manter sua sequência.",
  },
  {
    title: "Evolua no ritmo",
    description: "Sem pressão: o app mostra seu progresso e o que ainda falta.",
  },
];

export function OnboardingPage({
  habitsState,
  onComplete,
  isSubmitting,
}: OnboardingPageProps) {
  const [step, setStep] = useState<"intro" | "habits">("intro");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function toggleSelection(itemId: number) {
    setSelectedIds((current) =>
      current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId],
    );
  }

  async function handleCreateAndContinue() {
    const selected = habitsState.library.filter((item) =>
      selectedIds.includes(item.id),
    );

    if (selected.length === 0) {
      onComplete();
      return;
    }

    setIsCreating(true);
    setErrorMessage(null);

    for (const item of selected) {
      const created = await habitsState.create({
        name: item.name,
        description: item.description,
        icon: item.icon,
        categoryId: item.categoryId,
        frequencyType: item.frequencyType,
        weekdays: item.weekdays,
        weeklyTarget: item.weeklyTarget,
        startDate: getTodayIso(),
      });

      if (!created) {
        setErrorMessage(
          "Não foi possível criar um dos hábitos. Tente novamente ou continue sem eles.",
        );
        setIsCreating(false);
        return;
      }
    }

    setIsCreating(false);
    onComplete();
  }

  if (step === "intro") {
    return (
      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-content">
            Bem-vindo ao Habit App
          </h2>
          <p className="text-sm text-content-muted">
            Três passos rápidos para começar a acompanhar seus hábitos.
          </p>
        </div>

        <ul className="flex flex-col gap-3">
          {HIGHLIGHTS.map((highlight, index) => (
            <li key={highlight.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-content"
              >
                {index + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-content">
                  {highlight.title}
                </span>
                <span className="text-sm text-content-muted">
                  {highlight.description}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <Button type="button" onClick={() => setStep("habits")} fullWidth>
          Escolher hábitos
        </Button>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-content">
          Escolha seus hábitos
        </h2>
        <p className="text-sm text-content-muted">
          Comece com uma ou mais sugestões. Você pode ajustar tudo depois.
        </p>
      </div>

      {habitsState.status === "loading" ? (
        <p className="text-sm text-content-muted">Carregando sugestões...</p>
      ) : null}

      {habitsState.library.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {habitsState.library.map((item) => {
            const isSelected = selectedIds.includes(item.id);

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => toggleSelection(item.id)}
                  aria-pressed={isSelected}
                  className={`flex w-full items-center gap-3 rounded-card border px-4 py-3 text-left ${isSelected ? "border-accent bg-accent/10" : "border-border/60 bg-surface-elevated"}`}
                >
                  <span aria-hidden="true" className="text-xl">
                    {item.icon ?? "•"}
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="text-sm font-medium text-content">
                      {item.name}
                    </span>
                    <span className="text-xs text-content-muted">
                      {item.categoryName}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex size-6 items-center justify-center rounded-full border text-xs ${isSelected ? "border-transparent bg-accent text-accent-content" : "border-border/70 text-transparent"}`}
                  >
                    ✓
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {errorMessage ? (
        <p className="text-sm text-danger">{errorMessage}</p>
      ) : null}

      <Button
        type="button"
        onClick={() => void handleCreateAndContinue()}
        disabled={isCreating || isSubmitting}
        fullWidth
      >
        {isCreating
          ? "Criando hábitos..."
          : selectedIds.length > 0
            ? `Criar ${selectedIds.length} hábito(s) e continuar`
            : "Continuar sem hábitos"}
      </Button>
    </Card>
  );
}

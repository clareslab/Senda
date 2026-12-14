import { useState } from "react";

import type { Habit } from "../../shared/types/habits";
import type {
  Goal,
  GoalMetric,
  GoalPayload,
  GoalType,
} from "../../shared/types/goals";
import {
  addDays,
  getMonthEndIso,
  getMonthStartIso,
  getTodayIso,
  getWeekStartIso,
} from "../../shared/lib/dates";
import { Button } from "./ui/Button";
import { Modal } from "./ui/Modal";

const GOAL_TYPE_OPTIONS: { value: GoalType; label: string }[] = [
  { value: "HABIT", label: "Individual" },
  { value: "WEEKLY", label: "Semanal" },
  { value: "MONTHLY", label: "Mensal" },
];

const METRIC_OPTIONS: { value: GoalMetric; label: string }[] = [
  { value: "COMPLETIONS", label: "Realizações" },
  { value: "COMPLETE_DAYS", label: "Dias completos" },
  { value: "PERCENTAGE", label: "Consistência (%)" },
];

interface GoalEditorProps {
  goal: Goal | null;
  habits: Habit[];
  isSaving: boolean;
  onClose: () => void;
  onCreate: (payload: GoalPayload) => Promise<boolean>;
  onUpdate: (goalId: number, payload: GoalPayload) => Promise<boolean>;
  onArchive: (goalId: number) => Promise<boolean>;
}

function defaultPeriod(goalType: GoalType): { from: string; to: string } {
  const today = getTodayIso();

  if (goalType === "MONTHLY") {
    return { from: getMonthStartIso(today), to: getMonthEndIso(today) };
  }

  return { from: getWeekStartIso(today), to: addDays(getWeekStartIso(today), 6) };
}

export function GoalEditor({
  goal,
  habits,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
}: GoalEditorProps) {
  const isEditing = goal !== null;
  const initialType: GoalType = goal?.goalType ?? "WEEKLY";
  const [title, setTitle] = useState(() => goal?.title ?? "");
  const [goalType, setGoalType] = useState<GoalType>(initialType);
  const [habitId, setHabitId] = useState<number | null>(
    () => goal?.habitId ?? habits[0]?.id ?? null,
  );
  const [metric, setMetric] = useState<GoalMetric>(
    () => goal?.metric ?? "COMPLETIONS",
  );
  const [targetValue, setTargetValue] = useState(() => goal?.targetValue ?? 3);
  const [period, setPeriod] = useState(() =>
    goal
      ? { from: goal.periodStart, to: goal.periodEnd }
      : defaultPeriod(initialType),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleTypeChange(nextType: GoalType) {
    setGoalType(nextType);
    setMetric(nextType === "HABIT" ? "COMPLETIONS" : metric);

    if (!isEditing) {
      setPeriod(defaultPeriod(nextType));
    }
  }

  function validate(): string | null {
    if (title.trim().length === 0) {
      return "Informe o objetivo da meta.";
    }

    if (goalType === "HABIT" && habitId === null) {
      return "Escolha o hábito da meta.";
    }

    if (!Number.isInteger(targetValue) || targetValue <= 0) {
      return "Informe um objetivo válido.";
    }

    if (metric === "PERCENTAGE" && targetValue > 100) {
      return "A consistência máxima é 100%.";
    }

    if (period.to < period.from) {
      return "O fim do período deve ser após o início.";
    }

    return null;
  }

  async function handleSubmit() {
    const validationError = validate();

    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const payload: GoalPayload = {
      title: title.trim(),
      goalType,
      habitId: goalType === "HABIT" ? habitId : null,
      targetValue,
      metric,
      periodStart: period.from,
      periodEnd: period.to,
    };

    const saved = isEditing
      ? await onUpdate(goal.id, payload)
      : await onCreate(payload);

    if (saved) {
      onClose();
      return;
    }

    setErrorMessage("Não foi possível salvar a meta. Tente novamente.");
  }

  async function handleArchive() {
    if (!isEditing) {
      return;
    }

    const archived = await onArchive(goal.id);

    if (archived) {
      onClose();
    }
  }

  return (
    <Modal
      isOpen
      title={isEditing ? "Editar meta" : "Nova meta"}
      onClose={onClose}
      footer={
        <>
          {errorMessage ? (
            <p className="text-sm text-danger">{errorMessage}</p>
          ) : null}
          <Button type="button" onClick={handleSubmit} disabled={isSaving} fullWidth>
            {isSaving ? "Salvando..." : isEditing ? "Salvar alterações" : "Criar meta"}
          </Button>
          {isEditing ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleArchive}
              disabled={isSaving}
              fullWidth
            >
              Encerrar meta
            </Button>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-content">Objetivo</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={80}
            placeholder="Ex.: Caminhar três vezes"
            className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
          />
        </label>

        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-content">Tipo</span>
          <div className="flex flex-wrap gap-2">
            {GOAL_TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleTypeChange(option.value)}
                aria-pressed={goalType === option.value}
                disabled={isEditing}
                className={`rounded-full px-3 py-1.5 text-sm ${goalType === option.value ? "bg-accent text-accent-content" : "bg-surface-elevated text-content-muted"}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {goalType === "HABIT" ? (
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">Hábito</span>
            <select
              value={habitId ?? ""}
              onChange={(event) => setHabitId(Number(event.target.value))}
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            >
              {habits.map((habit) => (
                <option key={habit.id} value={habit.id}>
                  {habit.icon ? `${habit.icon} ` : ""}
                  {habit.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-content">Indicador</span>
          <select
            value={metric}
            onChange={(event) => setMetric(event.target.value as GoalMetric)}
            className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
          >
            {METRIC_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-content">
            {metric === "PERCENTAGE" ? "Consistência desejada (%)" : "Quantidade"}
          </span>
          <input
            type="number"
            min={1}
            max={metric === "PERCENTAGE" ? 100 : 1000}
            value={targetValue}
            onChange={(event) => setTargetValue(Number(event.target.value))}
            className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
          />
        </label>

        <div className="flex items-center gap-2">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-medium text-content">Início</span>
            <input
              type="date"
              value={period.from}
              onChange={(event) =>
                setPeriod((current) => ({ ...current, from: event.target.value }))
              }
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-medium text-content">Fim</span>
            <input
              type="date"
              value={period.to}
              onChange={(event) =>
                setPeriod((current) => ({ ...current, to: event.target.value }))
              }
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            />
          </label>
        </div>
      </div>
    </Modal>
  );
}

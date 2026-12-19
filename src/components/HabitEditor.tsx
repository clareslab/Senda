import { useState } from "react";

import type {
  Category,
  CreateHabitPayload,
  Habit,
  HabitFrequencyType,
  HabitLibraryItem,
  UpdateHabitPayload,
} from "../../shared/types/habits";
import { getTodayIso } from "../../shared/lib/dates";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Modal } from "./ui/Modal";

const ICON_OPTIONS = [
  "✨",
  "🏃",
  "🚶",
  "💧",
  "📖",
  "🧘",
  "🏋️",
  "🥗",
  "💰",
  "🛏️",
  "🌱",
  "📝",
];

const WEEKDAY_OPTIONS = [
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sáb" },
  { value: 7, label: "Dom" },
];

const FREQUENCY_OPTIONS: { value: HabitFrequencyType; label: string }[] = [
  { value: "DAILY", label: "Todo dia" },
  { value: "WEEKDAYS", label: "Dias da semana" },
  { value: "WEEKLY_TARGET", label: "Meta semanal" },
];

interface HabitEditorProps {
  habit: Habit | null;
  categories: Category[];
  library: HabitLibraryItem[];
  isSaving: boolean;
  onClose: () => void;
  onCreate: (payload: CreateHabitPayload) => Promise<boolean>;
  onUpdate: (habitId: number, payload: UpdateHabitPayload) => Promise<boolean>;
  onArchive: (habitId: number) => Promise<boolean>;
}

export function HabitEditor({
  habit,
  categories,
  library,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
}: HabitEditorProps) {
  const isEditing = habit !== null;
  const [name, setName] = useState(() => habit?.name ?? "");
  const [icon, setIcon] = useState<string | null>(() => habit?.icon ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(
    () => habit?.categoryId ?? categories[0]?.id ?? null,
  );
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>(
    () => habit?.frequencyType ?? "DAILY",
  );
  const [weekdays, setWeekdays] = useState<number[]>(
    () => habit?.weekdays ?? [1, 2, 3, 4, 5],
  );
  const [weeklyTarget, setWeeklyTarget] = useState<number>(
    () => habit?.weeklyTarget ?? 3,
  );
  const [startDate, setStartDate] = useState(getTodayIso());
  const [effectiveFrom, setEffectiveFrom] = useState(getTodayIso());
  const [showLibrary, setShowLibrary] = useState(!isEditing);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function toggleWeekday(day: number) {
    setWeekdays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((first, second) => first - second),
    );
  }

  function applyLibraryItem(item: HabitLibraryItem) {
    setName(item.name);
    setIcon(item.icon);
    setCategoryId(item.categoryId);
    setFrequencyType(item.frequencyType);
    setWeekdays(item.weekdays);
    setWeeklyTarget(item.weeklyTarget ?? 3);
    setShowLibrary(false);
  }

  function validate(): string | null {
    if (name.trim().length === 0) {
      return "Informe o nome do hábito.";
    }

    if (categoryId === null) {
      return "Escolha uma categoria.";
    }

    if (frequencyType === "WEEKDAYS" && weekdays.length === 0) {
      return "Escolha ao menos um dia da semana.";
    }

    return null;
  }

  async function handleSubmit() {
    const validationError = validate();

    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    if (categoryId === null) {
      setErrorMessage("Escolha uma categoria.");
      return;
    }

    const saved = isEditing
      ? await onUpdate(habit.id, {
          name: name.trim(),
          icon,
          categoryId,
          frequencyType,
          weekdays: frequencyType === "WEEKDAYS" ? weekdays : [],
          weeklyTarget: frequencyType === "WEEKLY_TARGET" ? weeklyTarget : null,
          effectiveFrom,
        })
      : await onCreate({
          name: name.trim(),
          description: null,
          icon,
          categoryId,
          frequencyType,
          weekdays: frequencyType === "WEEKDAYS" ? weekdays : [],
          weeklyTarget: frequencyType === "WEEKLY_TARGET" ? weeklyTarget : null,
          startDate,
        });

    if (saved) {
      onClose();
      return;
    }

    setErrorMessage("Não foi possível salvar o hábito. Tente novamente.");
  }

  async function handleArchive() {
    if (!isEditing) {
      return;
    }

    const archived = await onArchive(habit.id);

    if (archived) {
      onClose();
    }
  }

  return (
    <Modal
      isOpen
      title={isEditing ? "Editar hábito" : "Novo hábito"}
      onClose={onClose}
      footer={
        <>
          {errorMessage ? (
            <p className="text-sm text-danger">{errorMessage}</p>
          ) : null}
          <Button type="button" onClick={handleSubmit} disabled={isSaving} fullWidth>
            {isSaving ? "Salvando..." : isEditing ? "Salvar alterações" : "Criar hábito"}
          </Button>
          {isEditing ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleArchive}
              disabled={isSaving}
              fullWidth
            >
              Arquivar hábito
            </Button>
          ) : null}
        </>
      }
    >
      {!isEditing && showLibrary ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-content-muted">
            Comece por uma sugestão ou crie o seu próprio.
          </p>
          <div className="flex flex-wrap gap-2">
            {library.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyLibraryItem(item)}
                className="flex items-center gap-2 rounded-control border border-border/60 bg-surface-elevated px-3 py-2 text-sm text-content"
              >
                <span aria-hidden="true">{item.icon ?? "•"}</span>
                {item.name}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setShowLibrary(false)}
            fullWidth
          >
            Criar do zero
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">Nome</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              placeholder="Ex.: Caminhar 30 minutos"
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">Ícone</span>
            <div className="flex flex-wrap gap-2">
              {ICON_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setIcon(option)}
                  aria-pressed={icon === option}
                  className={`flex size-10 items-center justify-center rounded-control border text-lg ${icon === option ? "border-accent bg-accent/15" : "border-border/60 bg-surface-elevated"}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">Categoria</span>
            <select
              value={categoryId ?? ""}
              onChange={(event) => setCategoryId(Number(event.target.value))}
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.icon ? `${category.icon} ` : ""}
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">Frequência</span>
            <div className="flex flex-wrap gap-2">
              {FREQUENCY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFrequencyType(option.value)}
                  aria-pressed={frequencyType === option.value}
                  className={`rounded-full px-3 py-1.5 text-sm ${frequencyType === option.value ? "bg-accent text-accent-content" : "bg-surface-elevated text-content-muted"}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {frequencyType === "WEEKDAYS" ? (
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium text-content">
                Dias da semana
              </span>
              <div className="flex flex-wrap gap-2">
                {WEEKDAY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => toggleWeekday(option.value)}
                    aria-pressed={weekdays.includes(option.value)}
                    className={`min-w-11 rounded-control border px-3 py-1.5 text-sm ${weekdays.includes(option.value) ? "border-transparent bg-accent text-accent-content" : "border-border/60 bg-surface-elevated text-content-muted"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {frequencyType === "WEEKLY_TARGET" ? (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-content">
                Quantas vezes por semana
              </span>
              <select
                value={weeklyTarget}
                onChange={(event) => setWeeklyTarget(Number(event.target.value))}
                className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                  <option key={value} value={value}>
                    {value}x por semana
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-content">
              {isEditing ? "Mudança válida a partir de" : "Começar em"}
            </span>
            <input
              type="date"
              value={isEditing ? effectiveFrom : startDate}
              min={getTodayIso()}
              onChange={(event) =>
                isEditing
                  ? setEffectiveFrom(event.target.value)
                  : setStartDate(event.target.value)
              }
              className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
            />
          </label>

          {!isEditing ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowLibrary(true)}
              fullWidth
            >
              Ver sugestões da biblioteca
            </Button>
          ) : null}

          {isEditing ? (
            <Badge tone="neutral">
              Histórico preservado: registros anteriores não são alterados.
            </Badge>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

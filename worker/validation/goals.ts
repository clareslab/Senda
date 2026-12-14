import type {
  GoalMetric,
  GoalPayload,
  GoalPatch,
  GoalType,
} from "../../shared/types/goals";
import { diffDays, isValidIsoDate } from "../../shared/lib/dates";

const GOAL_TYPES: GoalType[] = ["HABIT", "WEEKLY", "MONTHLY"];
const GOAL_METRICS: GoalMetric[] = [
  "COMPLETIONS",
  "COMPLETE_DAYS",
  "PERCENTAGE",
];

const MAX_PERIOD_DAYS: Record<GoalType, number> = {
  HABIT: 366,
  WEEKLY: 7,
  MONTHLY: 31,
};

const MAX_TARGET_VALUE = 1000;
const MAX_TITLE_LENGTH = 80;

export type ParseResult<TValue> =
  | { ok: true; value: TValue }
  | { ok: false; errors: string[] };

type FieldResult<TValue> =
  | { ok: true; value: TValue }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseTitle(value: unknown): FieldResult<string> {
  if (typeof value !== "string") {
    return { ok: false, error: "title deve ser um texto." };
  }

  const title = value.trim();

  if (title.length === 0) {
    return { ok: false, error: "title não pode ficar vazio." };
  }

  if (title.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `title deve ter no máximo ${MAX_TITLE_LENGTH} caracteres.`,
    };
  }

  return { ok: true, value: title };
}

function parseGoalType(value: unknown): FieldResult<GoalType> {
  if (typeof value !== "string" || !GOAL_TYPES.includes(value as GoalType)) {
    return {
      ok: false,
      error: "goalType deve ser HABIT, WEEKLY ou MONTHLY.",
    };
  }

  return { ok: true, value: value as GoalType };
}

function parseMetric(value: unknown): FieldResult<GoalMetric> {
  if (
    typeof value !== "string" ||
    !GOAL_METRICS.includes(value as GoalMetric)
  ) {
    return {
      ok: false,
      error: "metric deve ser COMPLETIONS, COMPLETE_DAYS ou PERCENTAGE.",
    };
  }

  return { ok: true, value: value as GoalMetric };
}

function parseTargetValue(
  value: unknown,
  metric: GoalMetric | null,
): FieldResult<number> {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return {
      ok: false,
      error: "targetValue deve ser um inteiro positivo.",
    };
  }

  if (value > MAX_TARGET_VALUE) {
    return {
      ok: false,
      error: `targetValue deve ser no máximo ${MAX_TARGET_VALUE}.`,
    };
  }

  if (metric === "PERCENTAGE" && value > 100) {
    return {
      ok: false,
      error: "targetValue deve ser no máximo 100 quando metric é PERCENTAGE.",
    };
  }

  return { ok: true, value };
}

function parseHabitId(value: unknown): FieldResult<number | null> {
  if (value === null || value === undefined) {
    return { ok: true, value: null };
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return { ok: false, error: "habitId deve ser um inteiro positivo." };
  }

  return { ok: true, value };
}

function parseDate(value: unknown, field: string): FieldResult<string> {
  if (typeof value !== "string" || !isValidIsoDate(value)) {
    return {
      ok: false,
      error: `${field} deve ser uma data válida (YYYY-MM-DD).`,
    };
  }

  return { ok: true, value };
}

function validatePeriod(
  goalType: GoalType,
  periodStart: string,
  periodEnd: string,
  todayIso: string,
  enforceFuture = true,
): string[] {
  const errors: string[] = [];

  if (periodEnd < periodStart) {
    errors.push("periodEnd deve ser maior ou igual a periodStart.");
    return errors;
  }

  const span = diffDays(periodStart, periodEnd) + 1;

  if (span > MAX_PERIOD_DAYS[goalType]) {
    errors.push(
      `O período não pode passar de ${MAX_PERIOD_DAYS[goalType]} dias para metas ${goalType}.`,
    );
  }

  if (enforceFuture && periodEnd < todayIso) {
    errors.push("O período da meta não pode estar no passado.");
  }

  return errors;
}

export function parseGoalPayload(
  body: unknown,
  todayIso: string,
): ParseResult<GoalPayload> {
  if (!isRecord(body)) {
    return { ok: false, errors: ["Corpo da requisição inválido."] };
  }

  const errors: string[] = [];

  const title = parseTitle(body.title);

  if (!title.ok) {
    errors.push(title.error);
  }

  const goalType = parseGoalType(body.goalType ?? body.goal_type);

  if (!goalType.ok) {
    errors.push(goalType.error);
  }

  const metric = parseMetric(body.metric);

  if (!metric.ok) {
    errors.push(metric.error);
  }

  const targetValue = parseTargetValue(
    body.targetValue ?? body.target_value,
    metric.ok ? metric.value : null,
  );

  if (!targetValue.ok) {
    errors.push(targetValue.error);
  }

  const habitId = parseHabitId(body.habitId ?? body.habit_id);

  if (!habitId.ok) {
    errors.push(habitId.error);
  }

  const periodStart = parseDate(
    body.periodStart ?? body.period_start,
    "periodStart",
  );

  if (!periodStart.ok) {
    errors.push(periodStart.error);
  }

  const periodEnd = parseDate(
    body.periodEnd ?? body.period_end,
    "periodEnd",
  );

  if (!periodEnd.ok) {
    errors.push(periodEnd.error);
  }

  if (goalType.ok && periodStart.ok && periodEnd.ok) {
    errors.push(
      ...validatePeriod(
        goalType.value,
        periodStart.value,
        periodEnd.value,
        todayIso,
      ),
    );
  }

  if (goalType.ok && goalType.value === "HABIT" && habitId.ok && habitId.value === null) {
    errors.push("habitId é obrigatório para metas individuais.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title: (title as { ok: true; value: string }).value,
      goalType: (goalType as { ok: true; value: GoalType }).value,
      habitId: (habitId as { ok: true; value: number | null }).value,
      targetValue: (targetValue as { ok: true; value: number }).value,
      metric: (metric as { ok: true; value: GoalMetric }).value,
      periodStart: (periodStart as { ok: true; value: string }).value,
      periodEnd: (periodEnd as { ok: true; value: string }).value,
    },
  };
}

export function parseGoalPatch(body: unknown): ParseResult<GoalPatch> {
  if (!isRecord(body)) {
    return { ok: false, errors: ["Corpo da requisição inválido."] };
  }

  const errors: string[] = [];
  const patch: GoalPatch = {};

  if (body.title !== undefined) {
    const title = parseTitle(body.title);

    if (!title.ok) {
      errors.push(title.error);
    } else {
      patch.title = title.value;
    }
  }

  if (body.metric !== undefined) {
    const metric = parseMetric(body.metric);

    if (!metric.ok) {
      errors.push(metric.error);
    } else {
      patch.metric = metric.value;
    }
  }

  if (body.targetValue !== undefined || body.target_value !== undefined) {
    const metric =
      patch.metric ??
      (typeof body.metric === "string" &&
      GOAL_METRICS.includes(body.metric as GoalMetric)
        ? (body.metric as GoalMetric)
        : null);
    const targetValue = parseTargetValue(
      body.targetValue ?? body.target_value,
      metric,
    );

    if (!targetValue.ok) {
      errors.push(targetValue.error);
    } else {
      patch.targetValue = targetValue.value;
    }
  }

  if (body.habitId !== undefined || body.habit_id !== undefined) {
    const habitId = parseHabitId(body.habitId ?? body.habit_id);

    if (!habitId.ok) {
      errors.push(habitId.error);
    } else {
      patch.habitId = habitId.value;
    }
  }

  if (body.periodStart !== undefined || body.period_start !== undefined) {
    const result = parseDate(
      body.periodStart ?? body.period_start,
      "periodStart",
    );

    if (!result.ok) {
      errors.push(result.error);
    } else {
      patch.periodStart = result.value;
    }
  }

  if (body.periodEnd !== undefined || body.period_end !== undefined) {
    const result = parseDate(body.periodEnd ?? body.period_end, "periodEnd");

    if (!result.ok) {
      errors.push(result.error);
    } else {
      patch.periodEnd = result.value;
    }
  }

  if (body.goalType !== undefined || body.goal_type !== undefined) {
    errors.push("goalType não pode ser alterado após a criação da meta.");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: patch };
}

export function validateMergedGoal(
  current: GoalPayload,
  patch: GoalPatch,
  todayIso: string,
): ParseResult<GoalPayload> {
  const merged: GoalPayload = {
    title: patch.title ?? current.title,
    goalType: current.goalType,
    habitId: patch.habitId === undefined ? current.habitId : patch.habitId,
    targetValue: patch.targetValue ?? current.targetValue,
    metric: patch.metric ?? current.metric,
    periodStart: patch.periodStart ?? current.periodStart,
    periodEnd: patch.periodEnd ?? current.periodEnd,
  };
  const errors: string[] = [];

  if (merged.metric === "PERCENTAGE" && merged.targetValue > 100) {
    errors.push("targetValue deve ser no máximo 100 quando metric é PERCENTAGE.");
  }

  if (merged.goalType === "HABIT" && merged.habitId === null) {
    errors.push("habitId é obrigatório para metas individuais.");
  }

  const periodChanged =
    patch.periodStart !== undefined || patch.periodEnd !== undefined;

  errors.push(
    ...validatePeriod(
      merged.goalType,
      merged.periodStart,
      merged.periodEnd,
      todayIso,
      periodChanged,
    ),
  );

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: merged };
}

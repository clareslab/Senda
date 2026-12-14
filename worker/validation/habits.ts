import type {
  CreateHabitPayload,
  HabitFrequencyType,
  UpdateHabitPayload,
} from "../../shared/types/habits";
import { diffDays, isValidIsoDate } from "../../shared/lib/dates";
import { MAX_RETROACTIVE_DAYS } from "../../shared/lib/logs";

export const MAX_HABIT_NAME_LENGTH = 80;
export const MAX_HABIT_DESCRIPTION_LENGTH = 280;
export const MAX_HABIT_ICON_LENGTH = 40;
export const MAX_START_DATE_OFFSET_DAYS = 365;

const FREQUENCY_TYPES: HabitFrequencyType[] = [
  "DAILY",
  "WEEKDAYS",
  "WEEKLY_TARGET",
];

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readOptionalText(
  body: Record<string, unknown>,
  field: string,
  maxLength: number,
  errors: string[],
): string | null | undefined {
  if (!(field in body) || body[field] === undefined) {
    return undefined;
  }

  const value = body[field];

  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push(`${field} deve ser texto.`);
    return undefined;
  }

  const trimmed = value.trim();

  if (trimmed.length > maxLength) {
    errors.push(`${field} deve ter no máximo ${maxLength} caracteres.`);
    return undefined;
  }

  return trimmed.length > 0 ? trimmed : null;
}

function readFrequencyType(
  body: Record<string, unknown>,
  errors: string[],
): HabitFrequencyType | undefined {
  const value = body.frequencyType;

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string" || !FREQUENCY_TYPES.includes(value as HabitFrequencyType)) {
    errors.push("frequencyType deve ser DAILY, WEEKDAYS ou WEEKLY_TARGET.");
    return undefined;
  }

  return value as HabitFrequencyType;
}

function readWeekdays(
  body: Record<string, unknown>,
  errors: string[],
): number[] | undefined {
  const value = body.weekdays;

  if (value === undefined) {
    return undefined;
  }

  if (!Array.isArray(value)) {
    errors.push("weekdays deve ser uma lista de dias da semana.");
    return undefined;
  }

  const weekdays = value.map(Number);
  const valid = weekdays.every(
    (day) => Number.isInteger(day) && day >= 1 && day <= 7,
  );

  if (!valid) {
    errors.push("weekdays aceita somente dias de 1 (segunda) a 7 (domingo).");
    return undefined;
  }

  const unique = [...new Set(weekdays)].sort((first, second) => first - second);

  if (unique.length === 0) {
    errors.push("Escolha ao menos um dia da semana.");
    return undefined;
  }

  return unique;
}

function readWeeklyTarget(
  body: Record<string, unknown>,
  errors: string[],
): number | null | undefined {
  const value = body.weeklyTarget;

  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 7
  ) {
    errors.push("weeklyTarget deve ser um número inteiro entre 1 e 7.");
    return undefined;
  }

  return value;
}

function readCategoryId(
  body: Record<string, unknown>,
  errors: string[],
): number | undefined {
  const value = body.categoryId;

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    errors.push("categoryId deve ser um identificador válido.");
    return undefined;
  }

  return value;
}

function readStartDate(
  body: Record<string, unknown>,
  todayIso: string,
  errors: string[],
): string | undefined {
  const value = body.startDate;

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string" || !isValidIsoDate(value)) {
    errors.push("startDate deve ser uma data válida (YYYY-MM-DD).");
    return undefined;
  }

  if (diffDays(value, todayIso) > MAX_RETROACTIVE_DAYS) {
    errors.push(
      `startDate não pode ser anterior a ${MAX_RETROACTIVE_DAYS} dias.`,
    );
    return undefined;
  }

  if (diffDays(todayIso, value) > MAX_START_DATE_OFFSET_DAYS) {
    errors.push("startDate não pode ser superior a 365 dias.");
    return undefined;
  }

  return value;
}

function readEffectiveFrom(
  body: Record<string, unknown>,
  todayIso: string,
  errors: string[],
): string | undefined {
  const value = body.effectiveFrom;

  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string" || !isValidIsoDate(value)) {
    errors.push("effectiveFrom deve ser uma data válida (YYYY-MM-DD).");
    return undefined;
  }

  if (diffDays(todayIso, value) < 0) {
    errors.push("effectiveFrom não pode ser anterior a hoje.");
    return undefined;
  }

  return value;
}

export function parseCreateHabitInput(
  body: unknown,
  todayIso: string,
): ValidationResult<CreateHabitPayload> {
  const errors: string[] = [];

  if (!isRecord(body)) {
    return { ok: false, errors: ["Corpo da requisição inválido."] };
  }

  const name = readOptionalText(body, "name", MAX_HABIT_NAME_LENGTH, errors);

  if (name === undefined && !("name" in body)) {
    errors.push("name é obrigatório.");
  } else if (name === null) {
    errors.push("name é obrigatório.");
  }

  const description = readOptionalText(
    body,
    "description",
    MAX_HABIT_DESCRIPTION_LENGTH,
    errors,
  );
  const icon = readOptionalText(body, "icon", MAX_HABIT_ICON_LENGTH, errors);
  const categoryId = readCategoryId(body, errors);
  const frequencyType = readFrequencyType(body, errors);
  const weekdays = readWeekdays(body, errors);
  const weeklyTarget = readWeeklyTarget(body, errors);
  const startDate = readStartDate(body, todayIso, errors);

  if (categoryId === undefined && !("categoryId" in body)) {
    errors.push("categoryId é obrigatório.");
  }

  if (frequencyType === undefined && !("frequencyType" in body)) {
    errors.push("frequencyType é obrigatório.");
  }

  if (frequencyType === "WEEKDAYS") {
    if (!weekdays || weekdays.length === 0) {
      errors.push("Escolha ao menos um dia da semana.");
    }
  } else if (weekdays && weekdays.length > 0) {
    errors.push("weekdays só é aceito com frequencyType WEEKDAYS.");
  }

  if (frequencyType === "WEEKLY_TARGET") {
    if (weeklyTarget === undefined || weeklyTarget === null) {
      errors.push("weeklyTarget é obrigatório com frequencyType WEEKLY_TARGET.");
    }
  } else if (weeklyTarget !== undefined && weeklyTarget !== null) {
    errors.push(
      "weeklyTarget só é aceito com frequencyType WEEKLY_TARGET.",
    );
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      name: name as string,
      description: description ?? null,
      icon: icon ?? null,
      categoryId: categoryId as number,
      frequencyType: frequencyType as HabitFrequencyType,
      weekdays: weekdays ?? [],
      weeklyTarget: weeklyTarget ?? null,
      startDate: startDate ?? todayIso,
    },
  };
}

export function parseUpdateHabitInput(
  body: unknown,
  todayIso: string,
): ValidationResult<UpdateHabitPayload> {
  const errors: string[] = [];

  if (!isRecord(body)) {
    return { ok: false, errors: ["Corpo da requisição inválido."] };
  }

  const name = readOptionalText(body, "name", MAX_HABIT_NAME_LENGTH, errors);

  if (name === null) {
    errors.push("name é obrigatório.");
  }

  const description = readOptionalText(
    body,
    "description",
    MAX_HABIT_DESCRIPTION_LENGTH,
    errors,
  );
  const icon = readOptionalText(body, "icon", MAX_HABIT_ICON_LENGTH, errors);
  const categoryId = readCategoryId(body, errors);
  const frequencyType = readFrequencyType(body, errors);
  const weekdays = readWeekdays(body, errors);
  const weeklyTarget = readWeeklyTarget(body, errors);
  const effectiveFrom = readEffectiveFrom(body, todayIso, errors);

  if (frequencyType !== undefined) {
    if (frequencyType === "WEEKDAYS") {
      if (!weekdays || weekdays.length === 0) {
        errors.push("Escolha ao menos um dia da semana.");
      }
    } else if (weekdays && weekdays.length > 0) {
      errors.push("weekdays só é aceito com frequencyType WEEKDAYS.");
    }

    if (frequencyType === "WEEKLY_TARGET") {
      if (weeklyTarget === undefined || weeklyTarget === null) {
        errors.push(
          "weeklyTarget é obrigatório com frequencyType WEEKLY_TARGET.",
        );
      }
    } else if (weeklyTarget !== undefined && weeklyTarget !== null) {
      errors.push(
        "weeklyTarget só é aceito com frequencyType WEEKLY_TARGET.",
      );
    }
  } else {
    if (weekdays !== undefined) {
      errors.push("Informe frequencyType para alterar weekdays.");
    }

    if (weeklyTarget !== undefined) {
      errors.push("Informe frequencyType para alterar weeklyTarget.");
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const payload: UpdateHabitPayload = {};

  if (name !== undefined && name !== null) {
    payload.name = name;
  }

  if (description !== undefined) {
    payload.description = description;
  }

  if (icon !== undefined) {
    payload.icon = icon;
  }

  if (categoryId !== undefined) {
    payload.categoryId = categoryId;
  }

  if (frequencyType !== undefined) {
    payload.frequencyType = frequencyType;
    payload.weekdays = frequencyType === "WEEKDAYS" ? (weekdays ?? []) : [];
    payload.weeklyTarget =
      frequencyType === "WEEKLY_TARGET" ? (weeklyTarget ?? null) : null;
  }

  if (effectiveFrom !== undefined) {
    payload.effectiveFrom = effectiveFrom;
  }

  return { ok: true, value: payload };
}

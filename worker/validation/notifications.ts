import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from "../../shared/types/notifications";
import {
  isAllowedNotificationTime,
  NOTIFICATION_SLOTS,
} from "../../shared/lib/notifications";

export const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readBoolean(
  body: Record<string, unknown>,
  field: string,
  errors: string[],
): boolean | undefined {
  if (!(field in body) || body[field] === undefined) {
    return undefined;
  }

  if (typeof body[field] !== "boolean") {
    errors.push(`${field} deve ser verdadeiro ou falso.`);
    return undefined;
  }

  return body[field] as boolean;
}

function readTime(
  body: Record<string, unknown>,
  field: string,
  errors: string[],
): string | undefined {
  if (!(field in body) || body[field] === undefined) {
    return undefined;
  }

  const value = body[field];

  if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
    errors.push(`${field} deve usar o formato HH:MM.`);
    return undefined;
  }

  if (!isAllowedNotificationTime(value)) {
    errors.push(
      `${field} deve ser um dos horários disponíveis: ${NOTIFICATION_SLOTS.join(", ")}.`,
    );
    return undefined;
  }

  return value;
}

export function parseNotificationSettingsPatch(
  body: unknown,
): ValidationResult<NotificationSettingsPatch> {
  const errors: string[] = [];

  if (!isRecord(body)) {
    return { ok: false, errors: ["Corpo da requisição inválido."] };
  }

  const patch: NotificationSettingsPatch = {};
  const primaryEnabled = readBoolean(body, "primaryEnabled", errors);
  const primaryTime = readTime(body, "primaryTime", errors);
  const secondaryEnabled = readBoolean(body, "secondaryEnabled", errors);
  const secondaryTime = readTime(body, "secondaryTime", errors);

  if (
    primaryEnabled === undefined &&
    primaryTime === undefined &&
    secondaryEnabled === undefined &&
    secondaryTime === undefined
  ) {
    errors.push("Informe ao menos uma preferência de notificação.");
  }

  if (primaryEnabled !== undefined) {
    patch.primaryEnabled = primaryEnabled;
  }

  if (primaryTime !== undefined) {
    patch.primaryTime = primaryTime;
  }

  if (secondaryEnabled !== undefined) {
    patch.secondaryEnabled = secondaryEnabled;
  }

  if (secondaryTime !== undefined) {
    patch.secondaryTime = secondaryTime;
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value: patch };
}

export function validateMergedSettings(
  settings: NotificationSettings,
): ValidationResult<NotificationSettings> {
  if (
    settings.primaryEnabled &&
    settings.secondaryEnabled &&
    settings.primaryTime === settings.secondaryTime
  ) {
    return {
      ok: false,
      errors: [
        "Os horários principal e secundário devem ser diferentes quando ambos estão ativos.",
      ],
    };
  }

  return { ok: true, value: settings };
}

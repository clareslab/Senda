import { APP_TIME_ZONE } from "./dates";

export const NOTIFICATION_SLOTS = ["08:00", "14:00", "20:00", "22:00"] as const;
export const DEFAULT_PRIMARY_NOTIFICATION_TIME = "20:00";
export const DEFAULT_SECONDARY_NOTIFICATION_TIME = "08:00";
export const NOTIFICATION_SLOT_MINUTES = 5;
export const NOTIFICATION_RETRY_MINUTES = 30;

export interface LocalDateTime {
  dateIso: string;
  hour: number;
  minute: number;
  minutes: number;
}

export function isAllowedNotificationTime(value: string): boolean {
  const slots: readonly string[] = NOTIFICATION_SLOTS;

  return slots.includes(value);
}

export function getNotificationSlotMinutes(value: string): number | null {
  const [hour, minute] = value.split(":").map(Number);

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  return hour * 60 + minute;
}

export function getActiveNotificationSlot(
  currentMinutes: number,
): string | null {
  let activeSlot: string | null = null;
  let activeTarget = -1;

  for (const slot of NOTIFICATION_SLOTS) {
    const target = getNotificationSlotMinutes(slot);

    if (target === null) {
      continue;
    }

    const isActive =
      currentMinutes >= target &&
      currentMinutes < target + NOTIFICATION_RETRY_MINUTES;

    if (isActive && target > activeTarget) {
      activeSlot = slot;
      activeTarget = target;
    }
  }

  return activeSlot;
}

export function getLocalDateTime(
  now: Date = new Date(),
  timeZone: string = APP_TIME_ZONE,
): LocalDateTime {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = Number(values.get("year"));
  const month = Number(values.get("month"));
  const day = Number(values.get("day"));
  const hour = Number(values.get("hour"));
  const minute = Number(values.get("minute"));

  return {
    dateIso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    hour,
    minute,
    minutes: hour * 60 + minute,
  };
}

export function matchesNotificationSlot(
  configuredTime: string,
  currentMinutes: number,
): boolean {
  const target = getTargetMinutes(configuredTime);

  if (target === null) {
    return false;
  }

  const slot =
    Math.floor(currentMinutes / NOTIFICATION_SLOT_MINUTES) *
    NOTIFICATION_SLOT_MINUTES;

  return slot >= target && slot < target + NOTIFICATION_SLOT_MINUTES;
}

export function isNotificationRetryWindow(
  configuredTime: string,
  currentMinutes: number,
): boolean {
  const target = getTargetMinutes(configuredTime);

  if (target === null) {
    return false;
  }

  return (
    currentMinutes >= target &&
    currentMinutes < target + NOTIFICATION_RETRY_MINUTES
  );
}

function getTargetMinutes(configuredTime: string): number | null {
  const [hour, minute] = configuredTime.split(":").map(Number);

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  return hour * 60 + minute;
}

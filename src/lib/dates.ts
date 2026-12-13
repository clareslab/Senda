export const APP_TIME_ZONE = "America/Sao_Paulo";

export interface DayOption {
  iso: string;
  weekdayShort: string;
  weekdayLong: string;
  dayNumber: string;
  monthShort: string;
  isToday: boolean;
  isFuture: boolean;
  isPast: boolean;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseIso(iso: string): { year: number; month: number; day: number } {
  if (!ISO_DATE_PATTERN.test(iso)) {
    throw new Error(`Data inválida: ${iso}`);
  }

  const [year, month, day] = iso.split("-").map(Number);

  return { year, month, day };
}

export function getTodayIso(
  now: Date = new Date(),
  timeZone: string = APP_TIME_ZONE,
): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));

  return toIso(
    Number(values.get("year")),
    Number(values.get("month")),
    Number(values.get("day")),
  );
}

export function addDays(iso: string, days: number): string {
  const { year, month, day } = parseIso(iso);
  const timestamp = Date.UTC(year, month - 1, day) + days * 86_400_000;
  const shifted = new Date(timestamp);

  return toIso(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

export function diffDays(from: string, to: string): number {
  const start = parseIso(from);
  const end = parseIso(to);

  const startTimestamp = Date.UTC(start.year, start.month - 1, start.day);
  const endTimestamp = Date.UTC(end.year, end.month - 1, end.day);

  return Math.round((endTimestamp - startTimestamp) / 86_400_000);
}

export function getWeekdayIndex(iso: string): number {
  const { year, month, day } = parseIso(iso);

  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function formatDate(
  iso: string,
  options: Intl.DateTimeFormatOptions,
  timeZone: string = "UTC",
): string {
  const { year, month, day } = parseIso(iso);
  const timestamp = Date.UTC(year, month - 1, day, 12);

  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone }).format(
    new Date(timestamp),
  );
}

export function formatWeekdayShort(iso: string): string {
  return formatDate(iso, { weekday: "short" }).replace(".", "");
}

export function formatWeekdayLong(iso: string): string {
  return formatDate(iso, { weekday: "long" });
}

export function formatDayNumber(iso: string): string {
  return formatDate(iso, { day: "2-digit" });
}

export function formatMonthShort(iso: string): string {
  return formatDate(iso, { month: "short" }).replace(".", "");
}

export function formatLongDate(iso: string): string {
  return formatDate(iso, { day: "numeric", month: "long" });
}

export function buildDayOption(
  iso: string,
  todayIso: string,
): DayOption {
  const difference = diffDays(todayIso, iso);

  return {
    iso,
    weekdayShort: formatWeekdayShort(iso),
    weekdayLong: formatWeekdayLong(iso),
    dayNumber: formatDayNumber(iso),
    monthShort: formatMonthShort(iso),
    isToday: difference === 0,
    isFuture: difference > 0,
    isPast: difference < 0,
  };
}

export function buildWeekStrip(
  todayIso: string = getTodayIso(),
): DayOption[] {
  const days: DayOption[] = [];

  for (let offset = -3; offset <= 3; offset += 1) {
    days.push(buildDayOption(addDays(todayIso, offset), todayIso));
  }

  return days;
}

export function findDayOption(
  days: DayOption[],
  iso: string,
): DayOption | null {
  return days.find((day) => day.iso === iso) ?? null;
}

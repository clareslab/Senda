import type { Env } from "../env";
import { getTodayIso, isValidIsoDate } from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import { evaluateGamificationEvents } from "../services/gamification";
import {
  deleteLog,
  getCalendar,
  getDailySummary,
  listLogs,
  upsertLog,
} from "../services/logs";
import {
  getDefaultCalendarRange,
  getDefaultRange,
  parseDateRange,
  parseLogStatus,
  parseSingleDate,
} from "../validation/logs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
  Pragma: "no-cache",
};

async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return (await request.json()) as unknown;
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Corpo da requisição inválido.");
  }
}

function parseHabitId(value: string | undefined): number {
  const habitId = Number(value);

  if (!Number.isInteger(habitId) || habitId <= 0) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  return habitId;
}

function parseLogDate(value: string | undefined): string {
  if (!value || !isValidIsoDate(value)) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "date deve ser uma data válida (YYYY-MM-DD).",
    );
  }

  return value;
}

export async function handleUpsertLog(
  request: Request,
  env: Env,
  habitId: string | undefined,
  date: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const status = parseLogStatus(
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).status
      : undefined,
  );

  if (!status) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "status deve ser DONE ou NOT_DONE.",
    );
  }

  const habitIdValue = parseHabitId(habitId);
  const dateIso = parseLogDate(date);
  const todayIso = getTodayIso();
  const result = await upsertLog(
    env.DB,
    user.id,
    habitIdValue,
    dateIso,
    status,
    todayIso,
  );

  await evaluateGamificationEvents(
    env.DB,
    user.id,
    habitIdValue,
    dateIso,
    status,
    todayIso,
  );

  return jsonSuccess(result, { headers: NO_STORE_HEADERS });
}

export async function handleDeleteLog(
  request: Request,
  env: Env,
  habitId: string | undefined,
  date: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const result = await deleteLog(
    env.DB,
    user.id,
    parseHabitId(habitId),
    parseLogDate(date),
    getTodayIso(),
  );

  return jsonSuccess(result, { headers: NO_STORE_HEADERS });
}

export async function handleListLogs(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const range = parseDateRange(
    url.searchParams.get("from"),
    url.searchParams.get("to"),
    getDefaultRange(getTodayIso()),
  );

  if (!range.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", range.errors.join(" "));
  }

  const logs = await listLogs(env.DB, user.id, range.value.from, range.value.to);

  return jsonSuccess({ logs, ...range.value }, { headers: NO_STORE_HEADERS });
}

export async function handleDailySummary(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const date = parseSingleDate(url.searchParams.get("date"), getTodayIso());

  if (!date.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", date.errors.join(" "));
  }

  const summary = await getDailySummary(
    env.DB,
    user.id,
    date.value,
    getTodayIso(),
  );

  return jsonSuccess(summary, { headers: NO_STORE_HEADERS });
}

export async function handleCalendar(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const range = parseDateRange(
    url.searchParams.get("from"),
    url.searchParams.get("to"),
    getDefaultCalendarRange(getTodayIso()),
  );

  if (!range.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", range.errors.join(" "));
  }

  const days = await getCalendar(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
  );

  return jsonSuccess({ days, ...range.value }, { headers: NO_STORE_HEADERS });
}

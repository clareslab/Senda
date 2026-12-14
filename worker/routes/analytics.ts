import type { Env } from "../env";
import { getTodayIso } from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import {
  getAnalyticsOverview,
  getCategoryAnalytics,
  getDailyAnalytics,
  getHabitAnalytics,
  getPeriodAnalytics,
  type AnalyticsPeriod,
} from "../services/analytics";
import { getGamificationSummary } from "../services/gamification";
import {
  getDefaultRange,
  parseDateRange,
} from "../validation/logs";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
  Pragma: "no-cache",
};

const PERIODS: AnalyticsPeriod[] = ["week", "month", "all"];

function parsePeriod(value: string | null): AnalyticsPeriod {
  if (value === null || value === "") {
    return "week";
  }

  if (!PERIODS.includes(value as AnalyticsPeriod)) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "period deve ser week, month ou all.",
    );
  }

  return value as AnalyticsPeriod;
}

export async function handleAnalyticsOverview(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const period = parsePeriod(url.searchParams.get("period"));
  const todayIso = getTodayIso();
  const overview = await getAnalyticsOverview(env.DB, user.id, period, todayIso);
  const gamification = await getGamificationSummary(env.DB, user.id, todayIso);

  return jsonSuccess(
    {
      overview: {
        ...overview,
        points: gamification.points,
        level: gamification.level,
        levelName: gamification.levelName,
        currentStreak: gamification.currentStreak,
        bestStreak: gamification.bestStreak,
      },
    },
    { headers: NO_STORE_HEADERS },
  );
}

export async function handleAnalyticsDaily(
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

  const days = await getDailyAnalytics(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
  );

  return jsonSuccess({ days, ...range.value }, { headers: NO_STORE_HEADERS });
}

export async function handleAnalyticsHabits(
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

  const habits = await getHabitAnalytics(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
  );

  return jsonSuccess({ habits, ...range.value }, { headers: NO_STORE_HEADERS });
}

export async function handleAnalyticsCategories(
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

  const categories = await getCategoryAnalytics(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
  );

  return jsonSuccess(
    { categories, ...range.value },
    { headers: NO_STORE_HEADERS },
  );
}

export async function handleAnalyticsWeekly(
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

  const weeks = await getPeriodAnalytics(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
    "week",
  );

  return jsonSuccess({ weeks, ...range.value }, { headers: NO_STORE_HEADERS });
}

export async function handleAnalyticsMonthly(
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

  const months = await getPeriodAnalytics(
    env.DB,
    user.id,
    range.value.from,
    range.value.to,
    getTodayIso(),
    "month",
  );

  return jsonSuccess({ months, ...range.value }, { headers: NO_STORE_HEADERS });
}

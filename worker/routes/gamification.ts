import type { Env } from "../env";
import { getTodayIso } from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import {
  getGamificationSummary,
  listAchievements,
  listPointsHistory,
} from "../services/gamification";
import { parseHistoryQuery } from "../validation/gamification";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
  Pragma: "no-cache",
};

export async function handleGamificationSummary(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const summary = await getGamificationSummary(env.DB, user.id, getTodayIso());

  return jsonSuccess({ summary }, { headers: NO_STORE_HEADERS });
}

export async function handlePointsHistory(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const query = parseHistoryQuery(
    url.searchParams.get("limit"),
    url.searchParams.get("cursor"),
  );

  if (!query.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", query.errors.join(" "));
  }

  const page = await listPointsHistory(
    env.DB,
    user.id,
    query.value.limit,
    query.value.cursor,
  );

  return jsonSuccess(page, { headers: NO_STORE_HEADERS });
}

export async function handleListAchievements(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const achievements = await listAchievements(env.DB, user.id);

  return jsonSuccess({ achievements }, { headers: NO_STORE_HEADERS });
}

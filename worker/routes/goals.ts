import type { Env } from "../env";
import { getTodayIso } from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import {
  archiveGoal,
  createGoal,
  listGoals,
  updateGoal,
} from "../services/goals";
import {
  parseGoalPatch,
  parseGoalPayload,
  validateMergedGoal,
} from "../validation/goals";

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

function parseGoalId(value: string | undefined): number {
  const goalId = Number(value);

  if (!Number.isInteger(goalId) || goalId <= 0) {
    throw new ApiError(404, "GOAL_NOT_FOUND", "Meta não encontrada.");
  }

  return goalId;
}

export async function handleListGoals(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const goals = await listGoals(env.DB, user.id, getTodayIso());

  return jsonSuccess({ goals }, { headers: NO_STORE_HEADERS });
}

export async function handleCreateGoal(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const parsed = parseGoalPayload(body, getTodayIso());

  if (!parsed.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", parsed.errors.join(" "));
  }

  const goal = await createGoal(env.DB, user.id, parsed.value, getTodayIso());

  return jsonSuccess(
    { goal },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}

export async function handleUpdateGoal(
  request: Request,
  env: Env,
  goalId: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const parsed = parseGoalPatch(body);

  if (!parsed.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", parsed.errors.join(" "));
  }

  const todayIso = getTodayIso();
  const current = await listGoals(env.DB, user.id, todayIso);
  const existing = current.find((goal) => goal.id === parseGoalId(goalId));

  if (!existing) {
    throw new ApiError(404, "GOAL_NOT_FOUND", "Meta não encontrada.");
  }

  const merged = validateMergedGoal(
    {
      title: existing.title,
      goalType: existing.goalType,
      habitId: existing.habitId,
      targetValue: existing.targetValue,
      metric: existing.metric,
      periodStart: existing.periodStart,
      periodEnd: existing.periodEnd,
    },
    parsed.value,
    todayIso,
  );

  if (!merged.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", merged.errors.join(" "));
  }

  const goal = await updateGoal(
    env.DB,
    user.id,
    existing.id,
    merged.value,
    todayIso,
  );

  return jsonSuccess({ goal }, { headers: NO_STORE_HEADERS });
}

export async function handleArchiveGoal(
  request: Request,
  env: Env,
  goalId: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const goal = await archiveGoal(
    env.DB,
    user.id,
    parseGoalId(goalId),
    getTodayIso(),
  );

  return jsonSuccess({ goal }, { headers: NO_STORE_HEADERS });
}

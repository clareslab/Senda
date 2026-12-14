import type { Env } from "../env";
import { getTodayIso } from "../../shared/lib/dates";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import {
  archiveHabit,
  createHabit,
  findHabitById,
  listCategories,
  listHabitLibrary,
  listHabits,
  updateHabit,
} from "../services/habits";
import {
  parseCreateHabitInput,
  parseUpdateHabitInput,
} from "../validation/habits";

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

export async function handleListHabits(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const url = new URL(request.url);
  const includeArchived = url.searchParams.get("include_archived") === "true";
  const habits = await listHabits(env.DB, user.id, includeArchived);

  return jsonSuccess({ habits }, { headers: NO_STORE_HEADERS });
}

export async function handleCreateHabit(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const parsed = parseCreateHabitInput(body, getTodayIso());

  if (!parsed.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", parsed.errors.join(" "));
  }

  const habit = await createHabit(env.DB, user.id, parsed.value);

  return jsonSuccess(
    { habit },
    { status: 201, headers: NO_STORE_HEADERS },
  );
}

export async function handleGetHabit(
  request: Request,
  env: Env,
  habitId: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const habit = await findHabitById(env.DB, user.id, parseHabitId(habitId));

  if (!habit) {
    throw new ApiError(404, "HABIT_NOT_FOUND", "Hábito não encontrado.");
  }

  return jsonSuccess({ habit }, { headers: NO_STORE_HEADERS });
}

export async function handleUpdateHabit(
  request: Request,
  env: Env,
  habitId: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const parsed = parseUpdateHabitInput(body, getTodayIso());

  if (!parsed.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", parsed.errors.join(" "));
  }

  const habit = await updateHabit(
    env.DB,
    user.id,
    parseHabitId(habitId),
    parsed.value,
  );

  return jsonSuccess({ habit }, { headers: NO_STORE_HEADERS });
}

export async function handleArchiveHabit(
  request: Request,
  env: Env,
  habitId: string | undefined,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const habit = await archiveHabit(
    env.DB,
    user.id,
    parseHabitId(habitId),
    getTodayIso(),
  );

  return jsonSuccess({ habit }, { headers: NO_STORE_HEADERS });
}

export async function handleListCategories(
  request: Request,
  env: Env,
): Promise<Response> {
  await requireSessionIdentity(request, env);
  const categories = await listCategories(env.DB);

  return jsonSuccess({ categories }, { headers: NO_STORE_HEADERS });
}

export async function handleListHabitLibrary(
  request: Request,
  env: Env,
): Promise<Response> {
  await requireSessionIdentity(request, env);
  const library = await listHabitLibrary(env.DB);

  return jsonSuccess({ library }, { headers: NO_STORE_HEADERS });
}

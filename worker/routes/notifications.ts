import type { Env } from "../env";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import {
  getNotificationSettings,
  updateNotificationSettings,
} from "../services/notifications";
import {
  parseNotificationSettingsPatch,
  validateMergedSettings,
} from "../validation/notifications";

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

export async function handleGetNotificationSettings(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const settings = await getNotificationSettings(env.DB, user.id);

  return jsonSuccess({ settings }, { headers: NO_STORE_HEADERS });
}

export async function handleUpdateNotificationSettings(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const body = await readJsonBody(request);
  const parsed = parseNotificationSettingsPatch(body);

  if (!parsed.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", parsed.errors.join(" "));
  }

  const current = await getNotificationSettings(env.DB, user.id);
  const merged = {
    primaryEnabled: parsed.value.primaryEnabled ?? current.primaryEnabled,
    primaryTime: parsed.value.primaryTime ?? current.primaryTime,
    secondaryEnabled: parsed.value.secondaryEnabled ?? current.secondaryEnabled,
    secondaryTime: parsed.value.secondaryTime ?? current.secondaryTime,
  };
  const validation = validateMergedSettings(merged);

  if (!validation.ok) {
    throw new ApiError(400, "VALIDATION_ERROR", validation.errors.join(" "));
  }

  const settings = await updateNotificationSettings(env.DB, user.id, parsed.value);

  return jsonSuccess({ settings }, { headers: NO_STORE_HEADERS });
}

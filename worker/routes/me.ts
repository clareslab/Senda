import type { AuthenticatedUser } from "../../shared/types/api";
import type { Env } from "../env";
import { ApiError } from "../lib/errors";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import type { UserRow } from "../services/users";
import { findUserById, updateOnboardingCompleted } from "../services/users";

export function toAuthenticatedUser(row: UserRow): AuthenticatedUser {
  return {
    firstName: row.first_name,
    username: row.username,
    timezone: row.timezone,
    onboardingCompleted: row.onboarding_completed === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function handleMe(request: Request, env: Env): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);

  return jsonSuccess(toAuthenticatedUser(user), {
    headers: {
      "Cache-Control": "no-store, private",
      Pragma: "no-cache",
    },
  });
}

interface UpdateProfilePayload {
  onboardingCompleted?: unknown;
}

async function readProfilePayload(request: Request): Promise<UpdateProfilePayload> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Corpo da requisição inválido.");
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Corpo da requisição inválido.");
  }

  return body as UpdateProfilePayload;
}

export async function handleUpdateMe(
  request: Request,
  env: Env,
): Promise<Response> {
  const { user } = await requireSessionIdentity(request, env);
  const payload = await readProfilePayload(request);

  if (typeof payload.onboardingCompleted !== "boolean") {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "onboardingCompleted deve ser um booleano.",
    );
  }

  await updateOnboardingCompleted(env.DB, user.id, payload.onboardingCompleted);

  const updated = await findUserById(env.DB, user.id);

  if (!updated) {
    throw new ApiError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
  }

  return jsonSuccess(toAuthenticatedUser(updated), {
    headers: {
      "Cache-Control": "no-store, private",
      Pragma: "no-cache",
    },
  });
}

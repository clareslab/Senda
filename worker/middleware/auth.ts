import type { Env } from "../env";
import { assertValidEnvironment } from "../config";
import { extractBearerToken } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { findValidSession } from "../services/sessions";
import { findUserById, type UserRow } from "../services/users";

export interface AuthenticatedIdentity {
  sessionId: number;
  user: UserRow;
}

export async function requireSessionIdentity(
  request: Request,
  env: Env,
): Promise<AuthenticatedIdentity> {
  assertValidEnvironment(env);
  const token = extractBearerToken(request);
  const session = await findValidSession(env.DB, token);

  if (!session) {
    throw new ApiError(401, "SESSION_INVALID", "Sessão inválida ou expirada.");
  }

  const user = await findUserById(env.DB, session.user_id);

  if (!user) {
    throw new ApiError(401, "SESSION_INVALID", "Sessão inválida ou expirada.");
  }

  return { sessionId: session.id, user };
}

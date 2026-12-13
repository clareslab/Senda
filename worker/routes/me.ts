import type { AuthenticatedUser } from "../../shared/types/api";
import type { Env } from "../env";
import { jsonSuccess } from "../lib/responses";
import { requireSessionIdentity } from "../middleware/auth";
import type { UserRow } from "../services/users";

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

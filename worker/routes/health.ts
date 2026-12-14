import type { HealthStatus } from "../../shared/types/api";
import type { Env } from "../env";
import { assertValidEnvironment } from "../config";
import { jsonError, jsonSuccess } from "../lib/responses";

const REQUIRED_TABLES = [
  { name: "users", primaryKey: "id" },
  { name: "auth_sessions", primaryKey: "id" },
  { name: "telegram_updates", primaryKey: "update_id" },
  { name: "habits", primaryKey: "id" },
  { name: "habit_schedule", primaryKey: "id" },
  { name: "habit_frequency_history", primaryKey: "id" },
  { name: "categories", primaryKey: "id" },
  { name: "habit_library", primaryKey: "id" },
] as const;

async function checkDatabaseSchema(env: Env): Promise<void> {
  for (const table of REQUIRED_TABLES) {
    await env.DB.prepare(
      `SELECT ${table.primaryKey} FROM ${table.name} LIMIT 1`,
    ).first();
  }
}

export async function handleHealth(env: Env): Promise<Response> {
  try {
    assertValidEnvironment(env);
    await checkDatabaseSchema(env);
    return jsonSuccess<HealthStatus>({ status: "healthy" });
  } catch {
    return jsonError(
      "SERVICE_UNAVAILABLE",
      "Serviço indisponível.",
      503,
    );
  }
}

export function handleLiveness(): Response {
  return jsonSuccess({ status: "alive" });
}

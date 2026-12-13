import type { TelegramUserData } from "../../shared/types/telegram";

export interface UserRow {
  id: number;
  telegram_id: string;
  first_name: string | null;
  username: string | null;
  timezone: string;
  onboarding_completed: number;
  created_at: string;
  updated_at: string;
}

const USER_COLUMNS =
  "id, telegram_id, first_name, username, timezone, onboarding_completed, created_at, updated_at";

export async function findOrCreateUser(
  db: D1Database,
  telegramUser: TelegramUserData,
): Promise<UserRow> {
  const now = new Date().toISOString();

  const row = await db
    .prepare(
      `INSERT INTO users (
         telegram_id,
         first_name,
         username,
         timezone,
         onboarding_completed,
         created_at,
         updated_at
       ) VALUES (?, ?, ?, 'America/Sao_Paulo', 0, ?, ?)
       ON CONFLICT(telegram_id) DO UPDATE SET
         first_name = COALESCE(excluded.first_name, users.first_name),
         username = COALESCE(excluded.username, users.username),
         updated_at = excluded.updated_at
       RETURNING ${USER_COLUMNS}`,
    )
    .bind(
      String(telegramUser.id),
      telegramUser.first_name ?? null,
      telegramUser.username ?? null,
      now,
      now,
    )
    .first<UserRow>();

  if (!row) {
    throw new Error("Não foi possível identificar o usuário autenticado.");
  }

  return row;
}

export async function findUserById(
  db: D1Database,
  userId: number,
): Promise<UserRow | null> {
  const row = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
    .bind(userId)
    .first<UserRow>();

  return row ?? null;
}

export async function updateOnboardingCompleted(
  db: D1Database,
  userId: number,
  completed: boolean,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE users
       SET onboarding_completed = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(completed ? 1 : 0, new Date().toISOString(), userId)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

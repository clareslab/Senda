import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from "../../shared/types/notifications";
import { ApiError } from "../lib/errors";

interface SettingsRow {
  id: number;
  user_id: number;
  primary_enabled: number;
  primary_time: string;
  secondary_enabled: number;
  secondary_time: string;
  created_at: string;
  updated_at: string;
}

const SETTINGS_COLUMNS = `
  id, user_id, primary_enabled, primary_time,
  secondary_enabled, secondary_time, created_at, updated_at
`;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  primaryEnabled: true,
  primaryTime: "08:00",
  secondaryEnabled: true,
  secondaryTime: "20:00",
};

function toSettings(row: SettingsRow): NotificationSettings {
  return {
    primaryEnabled: row.primary_enabled === 1,
    primaryTime: row.primary_time,
    secondaryEnabled: row.secondary_enabled === 1,
    secondaryTime: row.secondary_time,
  };
}

export async function getNotificationSettings(
  db: D1Database,
  userId: number,
): Promise<NotificationSettings> {
  const row = await db
    .prepare(`SELECT ${SETTINGS_COLUMNS} FROM notification_settings WHERE user_id = ?`)
    .bind(userId)
    .first<SettingsRow>();

  if (row) {
    return toSettings(row);
  }

  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO notification_settings (
         user_id, primary_enabled, primary_time,
         secondary_enabled, secondary_time, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO NOTHING`,
    )
    .bind(
      userId,
      DEFAULT_NOTIFICATION_SETTINGS.primaryEnabled ? 1 : 0,
      DEFAULT_NOTIFICATION_SETTINGS.primaryTime,
      DEFAULT_NOTIFICATION_SETTINGS.secondaryEnabled ? 1 : 0,
      DEFAULT_NOTIFICATION_SETTINGS.secondaryTime,
      now,
      now,
    )
    .run();

  const created = await db
    .prepare(`SELECT ${SETTINGS_COLUMNS} FROM notification_settings WHERE user_id = ?`)
    .bind(userId)
    .first<SettingsRow>();

  if (!created) {
    throw new ApiError(
      500,
      "INTERNAL_ERROR",
      "Não foi possível carregar as preferências de notificação.",
    );
  }

  return toSettings(created);
}

export async function updateNotificationSettings(
  db: D1Database,
  userId: number,
  patch: NotificationSettingsPatch,
): Promise<NotificationSettings> {
  const current = await getNotificationSettings(db, userId);
  const merged: NotificationSettings = {
    primaryEnabled: patch.primaryEnabled ?? current.primaryEnabled,
    primaryTime: patch.primaryTime ?? current.primaryTime,
    secondaryEnabled: patch.secondaryEnabled ?? current.secondaryEnabled,
    secondaryTime: patch.secondaryTime ?? current.secondaryTime,
  };
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE notification_settings
       SET primary_enabled = ?, primary_time = ?,
           secondary_enabled = ?, secondary_time = ?, updated_at = ?
       WHERE user_id = ?`,
    )
    .bind(
      merged.primaryEnabled ? 1 : 0,
      merged.primaryTime,
      merged.secondaryEnabled ? 1 : 0,
      merged.secondaryTime,
      now,
      userId,
    )
    .run();

  return merged;
}

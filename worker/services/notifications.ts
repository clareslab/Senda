import type {
  NotificationSettings,
  NotificationSettingsPatch,
  NotificationType,
} from "../../shared/types/notifications";
import {
  DEFAULT_PRIMARY_NOTIFICATION_TIME,
  DEFAULT_SECONDARY_NOTIFICATION_TIME,
} from "../../shared/lib/notifications";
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

interface TargetRow {
  user_id: number;
  telegram_id: string;
  primary_enabled: number;
  primary_time: string;
  secondary_enabled: number;
  secondary_time: string;
}

export interface NotificationTarget {
  userId: number;
  telegramId: string;
  settings: NotificationSettings;
}

const SETTINGS_COLUMNS = `
  id, user_id, primary_enabled, primary_time,
  secondary_enabled, secondary_time, created_at, updated_at
`;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  primaryEnabled: true,
  primaryTime: DEFAULT_PRIMARY_NOTIFICATION_TIME,
  secondaryEnabled: true,
  secondaryTime: DEFAULT_SECONDARY_NOTIFICATION_TIME,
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

export async function listNotificationTargets(
  db: D1Database,
  slot: string,
): Promise<NotificationTarget[]> {
  const rows = await db
    .prepare(
      `SELECT
         s.user_id,
         u.telegram_id,
         s.primary_enabled,
         s.primary_time,
         s.secondary_enabled,
         s.secondary_time
       FROM notification_settings s
       JOIN users u ON u.id = s.user_id
       WHERE s.primary_time = ? OR s.secondary_time = ?`,
    )
    .bind(slot, slot)
    .all<TargetRow>();

  return rows.results.map((row) => ({
    userId: row.user_id,
    telegramId: row.telegram_id,
    settings: {
      primaryEnabled: row.primary_enabled === 1,
      primaryTime: row.primary_time,
      secondaryEnabled: row.secondary_enabled === 1,
      secondaryTime: row.secondary_time,
    },
  }));
}

export async function claimNotification(
  db: D1Database,
  userId: number,
  notificationType: NotificationType,
  notificationDate: string,
): Promise<number | null> {
  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO notification_history (
         user_id, notification_type, notification_date, status, created_at, updated_at
       ) VALUES (?, ?, ?, 'PENDING', ?, ?)
       ON CONFLICT(user_id, notification_type, notification_date) DO NOTHING`,
    )
    .bind(userId, notificationType, notificationDate, now, now)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    return reclaimFailedNotification(
      db,
      userId,
      notificationType,
      notificationDate,
      now,
    );
  }

  const row = await db
    .prepare(
      `SELECT id FROM notification_history
       WHERE user_id = ? AND notification_type = ? AND notification_date = ?`,
    )
    .bind(userId, notificationType, notificationDate)
    .first<{ id: number }>();

  return row?.id ?? null;
}

async function reclaimFailedNotification(
  db: D1Database,
  userId: number,
  notificationType: NotificationType,
  notificationDate: string,
  now: string,
): Promise<number | null> {
  const result = await db
    .prepare(
      `UPDATE notification_history
       SET status = 'PENDING', error_message = NULL, updated_at = ?
       WHERE user_id = ? AND notification_type = ? AND notification_date = ?
         AND status = 'FAILED'`,
    )
    .bind(now, userId, notificationType, notificationDate)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    return null;
  }

  const row = await db
    .prepare(
      `SELECT id FROM notification_history
       WHERE user_id = ? AND notification_type = ? AND notification_date = ?`,
    )
    .bind(userId, notificationType, notificationDate)
    .first<{ id: number }>();

  return row?.id ?? null;
}

export async function markNotificationSent(
  db: D1Database,
  notificationId: number,
): Promise<void> {
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE notification_history
       SET status = 'SENT', sent_at = ?, error_message = NULL, updated_at = ?
       WHERE id = ?`,
    )
    .bind(now, now, notificationId)
    .run();
}

export async function markNotificationFailed(
  db: D1Database,
  notificationId: number,
  errorMessage: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE notification_history
       SET status = 'FAILED', error_message = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(errorMessage.slice(0, 200), new Date().toISOString(), notificationId)
    .run();
}

export async function markNotificationSkipped(
  db: D1Database,
  notificationId: number,
): Promise<void> {
  await db
    .prepare(
      `UPDATE notification_history
       SET status = 'SKIPPED', error_message = NULL, updated_at = ?
       WHERE id = ?`,
    )
    .bind(new Date().toISOString(), notificationId)
    .run();
}

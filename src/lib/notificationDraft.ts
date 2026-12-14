import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from "../../shared/types/notifications";

export function applyNotificationDraft(
  current: NotificationSettings | null,
  base: NotificationSettings | null,
  patch: NotificationSettingsPatch,
): NotificationSettings | null {
  const source = current ?? base;

  if (!source) {
    return current;
  }

  return { ...source, ...patch };
}

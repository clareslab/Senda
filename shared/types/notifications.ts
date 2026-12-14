export type NotificationType = "PRIMARY" | "SECONDARY";

export interface NotificationSettings {
  primaryEnabled: boolean;
  primaryTime: string;
  secondaryEnabled: boolean;
  secondaryTime: string;
}

export interface NotificationSettingsPatch {
  primaryEnabled?: boolean;
  primaryTime?: string;
  secondaryEnabled?: boolean;
  secondaryTime?: string;
}

export interface NotificationHistoryEntry {
  id: number;
  notificationType: NotificationType;
  notificationDate: string;
  status: "PENDING" | "SENT" | "FAILED" | "SKIPPED";
  sentAt: string | null;
}

import type { Env } from "./env";
import type { NotificationType } from "../shared/types/notifications";
import {
  getLocalDateTime,
  isNotificationRetryWindow,
  matchesNotificationSlot,
} from "../shared/lib/notifications";
import { getDailySummary } from "./services/logs";
import {
  claimNotification,
  listNotificationTargets,
  markNotificationFailed,
  markNotificationSent,
  markNotificationSkipped,
} from "./services/notifications";
import { sendTelegramMessage } from "./telegram/bot";

export interface RoutineOptions {
  now?: Date;
}

export interface RoutineResult {
  processed: number;
  sent: number;
  skipped: number;
  failed: number;
}

function isDue(configuredTime: string, currentMinutes: number): boolean {
  return (
    matchesNotificationSlot(configuredTime, currentMinutes) ||
    isNotificationRetryWindow(configuredTime, currentMinutes)
  );
}

function buildMessage(
  type: NotificationType,
  pendingCount: number,
): string {  if (type === "PRIMARY") {
    return pendingCount > 0
      ? `Bom dia! Você tem ${pendingCount} hábito(s) para hoje. Abra o Habit App para registrar.`
      : "Bom dia! Confira sua lista de hábitos no Habit App.";
  }

  return pendingCount > 0
    ? `Ainda há ${pendingCount} hábito(s) pendente(s) hoje. Falta pouco — abra o Habit App.`
    : "Tudo certo por hoje! Abra o Habit App para ver seu progresso.";
}

export async function runNotificationRoutine(
  env: Env,
  options: RoutineOptions = {},
): Promise<RoutineResult> {
  const now = options.now ?? new Date();
  const local = getLocalDateTime(now);
  const result: RoutineResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
  };
  const targets = await listNotificationTargets(env.DB);

  for (const target of targets) {
    const dueTypes: NotificationType[] = [];

    if (
      target.settings.primaryEnabled &&
      isDue(
        target.settings.primaryTime,
        local.minutes,
      )
    ) {
      dueTypes.push("PRIMARY");
    }

    if (
      target.settings.secondaryEnabled &&
      isDue(
        target.settings.secondaryTime,
        local.minutes,
      )
    ) {
      dueTypes.push("SECONDARY");
    }

    if (dueTypes.length === 0) {
      continue;
    }

    const summary = await getDailySummary(
      env.DB,
      target.userId,
      local.dateIso,
      local.dateIso,
    );
    const pendingCount = summary.habits.filter(
      (habit) => habit.state === "PENDING",
    ).length;

    for (const type of dueTypes) {
      if (type === "SECONDARY" && pendingCount === 0) {
        const skippedId = await claimNotification(
          env.DB,
          target.userId,
          type,
          local.dateIso,
        );

        if (skippedId) {
          await markNotificationSkipped(env.DB, skippedId);
          result.skipped += 1;
        }

        continue;
      }

      const notificationId = await claimNotification(
        env.DB,
        target.userId,
        type,
        local.dateIso,
      );

      if (!notificationId) {
        continue;
      }

      result.processed += 1;

      try {
        await sendTelegramMessage(
          env,
          Number(target.telegramId),
          buildMessage(type, pendingCount),
        );
        await markNotificationSent(env.DB, notificationId);
        result.sent += 1;
      } catch (error) {
        await markNotificationFailed(
          env.DB,
          notificationId,
          error instanceof Error ? error.message : "unknown_error",
        );
        result.failed += 1;
        console.error(
          JSON.stringify({
            level: "error",
            event: "notification_failed",
            errorCode: "TELEGRAM_API_ERROR",
            userId: target.userId,
            notificationType: type,
          }),
        );
      }
    }
  }

  return result;
}

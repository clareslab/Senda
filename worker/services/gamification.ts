import type {
  Achievement,
  GamificationSummary,
  PointEventType,
  PointsHistoryEntry,
  PointsHistoryPage,
} from "../../shared/types/gamification";
import type { CalendarDay } from "../../shared/types/habits";
import {
  calculateStreaks,
  getDayCompletionStatus,
  getLevelForPoints,
  getStreakMilestones,
  POINT_VALUES,
  type StreakDay,
} from "../../shared/lib/gamification";
import type { LogStatus } from "../../shared/lib/logs";
import { addDays } from "../../shared/lib/dates";
import { getCalendar, getDailySummary } from "./logs";

const SUMMARY_WINDOW_DAYS = 365;
const MILESTONE_WINDOW_DAYS = 30;

interface HistoryRow {
  id: number;
  event_type: PointEventType;
  points: number;
  description: string | null;
  reference_id: string | null;
  created_at: string;
}

interface AchievementRow {
  code: string;
  name: string;
  description: string;
  icon: string | null;
  unlocked_at: string | null;
}

function buildStreakDays(
  days: CalendarDay[],
  openIso: string | null,
): StreakDay[] {
  return days.map((day) => {
    const status = getDayCompletionStatus(day.scheduled, day.completed);

    if (status === "INCOMPLETE" && day.date === openIso) {
      return { date: day.date, status: "NEUTRAL" };
    }

    return { date: day.date, status };
  });
}

export async function awardPoints(
  db: D1Database,
  userId: number,
  eventType: PointEventType,
  idempotencyKey: string,
  points: number,
  description: string,
  referenceId: string | null,
): Promise<boolean> {
  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO points_history (
         user_id, event_type, idempotency_key, reference_id,
         points, description, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, idempotency_key) DO NOTHING`,
    )
    .bind(userId, eventType, idempotencyKey, referenceId, points, description, now)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function unlockAchievement(
  db: D1Database,
  userId: number,
  code: string,
): Promise<boolean> {
  const now = new Date().toISOString();
  const result = await db
    .prepare(
      `INSERT INTO user_achievements (user_id, achievement_id, unlocked_at)
       SELECT ?, id, ? FROM achievements
       WHERE code = ? AND active = 1
       ON CONFLICT(user_id, achievement_id) DO NOTHING`,
    )
    .bind(userId, now, code)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

async function totalPoints(db: D1Database, userId: number): Promise<number> {
  const row = await db
    .prepare(
      "SELECT COALESCE(SUM(points), 0) AS total FROM points_history WHERE user_id = ?",
    )
    .bind(userId)
    .first<{ total: number }>();

  return row?.total ?? 0;
}

export async function listPointsHistory(
  db: D1Database,
  userId: number,
  limit: number,
  cursor: number | null,
): Promise<PointsHistoryPage> {
  const rows = await db
    .prepare(
      `SELECT id, event_type, points, description, reference_id, created_at
       FROM points_history
       WHERE user_id = ? AND (? IS NULL OR id < ?)
       ORDER BY id DESC
       LIMIT ?`,
    )
    .bind(userId, cursor, cursor, limit + 1)
    .all<HistoryRow>();

  const hasMore = rows.results.length > limit;
  const entries: PointsHistoryEntry[] = rows.results
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      eventType: row.event_type,
      points: row.points,
      description: row.description ?? "Pontuação",
      referenceId: row.reference_id,
      createdAt: row.created_at,
    }));

  const lastEntry = entries[entries.length - 1];

  return {
    entries,
    nextCursor: hasMore && lastEntry ? String(lastEntry.id) : null,
  };
}

export async function listAchievements(
  db: D1Database,
  userId: number,
): Promise<Achievement[]> {
  const rows = await db
    .prepare(
      `SELECT a.code, a.name, a.description, a.icon, ua.unlocked_at
       FROM achievements a
       LEFT JOIN user_achievements ua
         ON ua.achievement_id = a.id AND ua.user_id = ?
       WHERE a.active = 1
       ORDER BY a.id`,
    )
    .bind(userId)
    .all<AchievementRow>();

  return rows.results.map((row) => ({
    code: row.code,
    name: row.name,
    description: row.description,
    icon: row.icon,
    unlockedAt: row.unlocked_at,
  }));
}

export async function getGamificationSummary(
  db: D1Database,
  userId: number,
  todayIso: string,
): Promise<GamificationSummary> {
  const points = await totalPoints(db, userId);
  const level = getLevelForPoints(points);
  const from = addDays(todayIso, -(SUMMARY_WINDOW_DAYS - 1));
  const calendar = await getCalendar(db, userId, from, todayIso, todayIso);
  const streakDays = buildStreakDays(calendar, todayIso);
  const streaks = calculateStreaks(streakDays);

  return {
    points,
    level: level.level,
    levelName: level.name,
    currentLevelPoints: level.currentLevelPoints,
    nextLevelPoints: level.nextLevelPoints,
    pointsToNextLevel: level.pointsToNextLevel,
    currentStreak: streaks.current,
    bestStreak: streaks.best,
    completedDays: streakDays.filter((day) => day.status === "COMPLETE").length,
  };
}

export async function evaluateGamificationEvents(
  db: D1Database,
  userId: number,
  habitId: number,
  dateIso: string,
  status: LogStatus,
  todayIso: string,
): Promise<void> {
  if (status === "DONE") {
    await awardPoints(
      db,
      userId,
      "HABIT_DONE",
      `habit_done:${habitId}:${dateIso}`,
      POINT_VALUES.HABIT_DONE,
      "Hábito realizado",
      String(habitId),
    );
    await unlockAchievement(db, userId, "first_habit_done");
  }

  const summary = await getDailySummary(db, userId, dateIso, todayIso);

  if (!summary.progress.isComplete) {
    return;
  }

  await awardPoints(
    db,
    userId,
    "DAY_COMPLETE",
    `day_complete:${dateIso}`,
    POINT_VALUES.DAY_COMPLETE,
    "Dia completo",
    dateIso,
  );
  await unlockAchievement(db, userId, "first_complete_day");

  const from = addDays(dateIso, -(MILESTONE_WINDOW_DAYS - 1));
  const calendar = await getCalendar(db, userId, from, dateIso, todayIso);
  const streakDays = buildStreakDays(
    calendar,
    dateIso === todayIso ? dateIso : null,
  );
  const streaks = calculateStreaks(streakDays);
  const milestones = getStreakMilestones(streaks.current);

  if (milestones.sevenDay) {
    await awardPoints(
      db,
      userId,
      "STREAK_7",
      `streak_7:${dateIso}`,
      POINT_VALUES.STREAK_7,
      "Sequência de 7 dias completos",
      dateIso,
    );
    await unlockAchievement(db, userId, "first_week_complete");
  }

  if (milestones.thirtyDay) {
    await awardPoints(
      db,
      userId,
      "STREAK_30",
      `streak_30:${dateIso}`,
      POINT_VALUES.STREAK_30,
      "Sequência de 30 dias completos",
      dateIso,
    );
  }
}

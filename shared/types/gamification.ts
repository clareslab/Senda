export type PointEventType =
  | "HABIT_DONE"
  | "DAY_COMPLETE"
  | "STREAK_7"
  | "STREAK_30";

export interface PointsHistoryEntry {
  id: number;
  eventType: PointEventType;
  points: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

export interface PointsHistoryPage {
  entries: PointsHistoryEntry[];
  nextCursor: string | null;
}

export interface GamificationSummary {
  points: number;
  level: number;
  levelName: string;
  currentLevelPoints: number;
  nextLevelPoints: number | null;
  pointsToNextLevel: number | null;
  currentStreak: number;
  bestStreak: number;
  completedDays: number;
}

export interface Achievement {
  code: string;
  name: string;
  description: string;
  icon: string | null;
  unlockedAt: string | null;
}

export const POINT_VALUES = {
  HABIT_DONE: 10,
  DAY_COMPLETE: 20,
  STREAK_7: 50,
  STREAK_30: 200,
} as const;

export type PointEventType = keyof typeof POINT_VALUES;

export const LEVELS = [
  { name: "Iniciante", points: 0 },
  { name: "Consistente", points: 300 },
  { name: "Disciplinado", points: 800 },
  { name: "Determinado", points: 1500 },
  { name: "Imparável", points: 3000 },
  { name: "Mestre dos Hábitos", points: 5000 },
] as const;

export type DayCompletionStatus = "COMPLETE" | "INCOMPLETE" | "NEUTRAL";

export interface StreakDay {
  date: string;
  status: DayCompletionStatus;
}

export interface StreakResult {
  current: number;
  best: number;
}

export interface LevelInfo {
  level: number;
  name: string;
  currentLevelPoints: number;
  nextLevelPoints: number | null;
  pointsToNextLevel: number | null;
}

export function calculateStreaks(days: StreakDay[]): StreakResult {
  const sorted = [...days].sort((left, right) =>
    left.date.localeCompare(right.date),
  );

  let run = 0;
  let best = 0;

  for (const day of sorted) {
    if (day.status === "COMPLETE") {
      run += 1;
      best = Math.max(best, run);
      continue;
    }

    if (day.status === "NEUTRAL") {
      continue;
    }

    run = 0;
  }

  let current = 0;

  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const day = sorted[index];

    if (day.status === "NEUTRAL") {
      continue;
    }

    if (day.status === "COMPLETE") {
      current += 1;
      continue;
    }

    break;
  }

  return { current, best };
}

export function getLevelForPoints(points: number): LevelInfo {
  const safePoints = Math.max(0, Math.floor(points));
  let levelIndex = 0;

  for (let index = 1; index < LEVELS.length; index += 1) {
    if (safePoints >= LEVELS[index].points) {
      levelIndex = index;
    }
  }

  const current = LEVELS[levelIndex];
  const next = LEVELS[levelIndex + 1] ?? null;

  return {
    level: levelIndex + 1,
    name: current.name,
    currentLevelPoints: current.points,
    nextLevelPoints: next ? next.points : null,
    pointsToNextLevel: next ? Math.max(0, next.points - safePoints) : null,
  };
}

export function getStreakMilestones(streak: number): {
  sevenDay: boolean;
  thirtyDay: boolean;
} {
  return {
    sevenDay: streak >= 7 && streak % 7 === 0,
    thirtyDay: streak >= 30 && streak % 30 === 0,
  };
}

export function getDayCompletionStatus(
  scheduled: number,
  completed: number,
): DayCompletionStatus {
  if (scheduled <= 0) {
    return "NEUTRAL";
  }

  return completed >= scheduled ? "COMPLETE" : "INCOMPLETE";
}

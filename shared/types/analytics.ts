export type AnalyticsPeriod = "week" | "month" | "all";

export interface AnalyticsOverview {
  period: AnalyticsPeriod;
  from: string;
  to: string;
  totalCompletions: number;
  totalScheduled: number;
  completeDays: number;
  consistency: number;
  activeDays: number;
  points: number;
  level: number;
  levelName: string;
  currentStreak: number;
  bestStreak: number;
}

export interface DailyAnalytics {
  date: string;
  completed: number;
  scheduled: number;
  percentage: number;
  isComplete: boolean;
}

export interface HabitPerformance {
  habitId: number;
  name: string;
  icon: string | null;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  completions: number;
  scheduled: number;
  percentage: number;
}

export interface CategoryPerformance {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  icon: string | null;
  completions: number;
  scheduled: number;
  percentage: number;
}

export interface PeriodAnalytics {
  period: string;
  from: string;
  to: string;
  completions: number;
  completeDays: number;
  scheduled: number;
  percentage: number;
}

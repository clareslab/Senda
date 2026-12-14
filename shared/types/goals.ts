export type GoalType = "HABIT" | "WEEKLY" | "MONTHLY";

export type GoalMetric = "COMPLETIONS" | "COMPLETE_DAYS" | "PERCENTAGE";

export type GoalStatus =
  | "IN_PROGRESS"
  | "COMPLETED"
  | "NOT_ACHIEVED"
  | "CLOSED";

export interface Goal {
  id: number;
  title: string;
  goalType: GoalType;
  habitId: number | null;
  targetValue: number;
  metric: GoalMetric;
  periodStart: string;
  periodEnd: string;
  active: boolean;
  progress: number;
  percentage: number;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface GoalPayload {
  title: string;
  goalType: GoalType;
  habitId: number | null;
  targetValue: number;
  metric: GoalMetric;
  periodStart: string;
  periodEnd: string;
}

export type GoalPatch = Partial<Omit<GoalPayload, "goalType">>;

export interface GoalProgressInput {
  targetValue: number;
  metric: GoalMetric;
  achieved: number;
  periodEnd: string;
  todayIso: string;
  active: boolean;
}

export interface GoalProgress {
  progress: number;
  percentage: number;
  status: GoalStatus;
}

export function calculateGoalProgress(
  input: GoalProgressInput,
): GoalProgress {
  const achieved = Math.max(0, input.achieved);

  if (!input.active) {
    return {
      progress: achieved,
      percentage: calculatePercentage(input.metric, achieved, input.targetValue),
      status: "CLOSED",
    };
  }

  const percentage = calculatePercentage(
    input.metric,
    achieved,
    input.targetValue,
  );

  if (achieved >= input.targetValue) {
    return { progress: achieved, percentage, status: "COMPLETED" };
  }

  if (input.periodEnd < input.todayIso) {
    return { progress: achieved, percentage, status: "NOT_ACHIEVED" };
  }

  return { progress: achieved, percentage, status: "IN_PROGRESS" };
}

function calculatePercentage(
  metric: GoalMetric,
  achieved: number,
  targetValue: number,
): number {
  if (metric === "PERCENTAGE") {
    return Math.min(100, Math.round(achieved));
  }

  if (targetValue <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((achieved / targetValue) * 100));
}

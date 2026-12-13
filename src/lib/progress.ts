export interface ProgressSummary {
  completed: number;
  scheduled: number;
  percentage: number;
  isComplete: boolean;
  isEmpty: boolean;
}

export function calculateProgress(
  completed: number,
  scheduled: number,
): ProgressSummary {
  const safeScheduled = Math.max(0, scheduled);
  const safeCompleted = Math.min(Math.max(0, completed), safeScheduled);
  const percentage =
    safeScheduled === 0 ? 0 : Math.round((safeCompleted / safeScheduled) * 100);

  return {
    completed: safeCompleted,
    scheduled: safeScheduled,
    percentage,
    isComplete: safeScheduled > 0 && safeCompleted === safeScheduled,
    isEmpty: safeScheduled === 0,
  };
}

export function formatProgressLabel(summary: ProgressSummary): string {
  if (summary.isEmpty) {
    return "Nenhum hábito previsto";
  }

  return `${summary.completed} de ${summary.scheduled} hábitos realizados`;
}

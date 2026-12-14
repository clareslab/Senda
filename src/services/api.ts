import type {
  ApiResponse,
  AuthenticatedUser,
  SessionCredentials,
  UpdateProfilePayload,
} from "../../shared/types/api";
import type {
  CalendarDay,
  Category,
  CreateHabitPayload,
  DailySummary,
  Habit,
  HabitLibraryItem,
  LogStatus,
  UpdateHabitPayload,
} from "../../shared/types/habits";
import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from "../../shared/types/notifications";
import type {
  Achievement,
  GamificationSummary,
  PointsHistoryEntry,
} from "../../shared/types/gamification";
import type {
  AnalyticsOverview,
  CategoryPerformance,
  DailyAnalytics,
  HabitPerformance,
  PeriodAnalytics,
} from "../../shared/types/analytics";
import type {
  Goal,
  GoalMetric,
  GoalPayload,
  GoalPatch,
  GoalType,
} from "../../shared/types/goals";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(
  /\/+$/,
  "",
);

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export class ApiRequestError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isNullableString(value.firstName) &&
    isNullableString(value.username) &&
    typeof value.timezone === "string" &&
    typeof value.onboardingCompleted === "boolean" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

function isSessionCredentials(value: unknown): value is SessionCredentials {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.token === "string" &&
    SESSION_TOKEN_PATTERN.test(value.token) &&
    typeof value.expiresAt === "string" &&
    !Number.isNaN(Date.parse(value.expiresAt))
  );
}

function isCategory(value: unknown): value is Category {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    typeof value.code === "string" &&
    typeof value.name === "string" &&
    isNullableString(value.icon) &&
    isNullableString(value.description)
  );
}

function isHabit(value: unknown): value is Habit {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    typeof value.name === "string" &&
    isNullableString(value.description) &&
    isNullableString(value.icon) &&
    typeof value.categoryId === "number" &&
    typeof value.categoryCode === "string" &&
    typeof value.categoryName === "string" &&
    isNullableString(value.categoryIcon) &&
    (value.frequencyType === "DAILY" ||
      value.frequencyType === "WEEKDAYS" ||
      value.frequencyType === "WEEKLY_TARGET") &&
    Array.isArray(value.weekdays) &&
    value.weekdays.every((day) => typeof day === "number") &&
    (value.weeklyTarget === null || typeof value.weeklyTarget === "number") &&
    typeof value.active === "boolean" &&
    typeof value.startDate === "string" &&
    isNullableString(value.endDate) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

function isHabitLibraryItem(value: unknown): value is HabitLibraryItem {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    typeof value.categoryId === "number" &&
    typeof value.categoryCode === "string" &&
    typeof value.categoryName === "string" &&
    isNullableString(value.categoryIcon) &&
    typeof value.name === "string" &&
    isNullableString(value.description) &&
    isNullableString(value.icon) &&
    (value.frequencyType === "DAILY" ||
      value.frequencyType === "WEEKDAYS" ||
      value.frequencyType === "WEEKLY_TARGET") &&
    Array.isArray(value.weekdays) &&
    value.weekdays.every((day) => typeof day === "number") &&
    (value.weeklyTarget === null || typeof value.weeklyTarget === "number")
  );
}

async function requestData(
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });

  let payload: ApiResponse<unknown>;

  try {
    payload = (await response.json()) as ApiResponse<unknown>;
  } catch {
    throw new ApiRequestError(
      response.ok ? "INVALID_RESPONSE" : "REQUEST_FAILED",
      "Não foi possível identificar o usuário.",
    );
  }

  if (typeof payload.success !== "boolean") {
    throw new ApiRequestError(
      response.ok ? "INVALID_RESPONSE" : "REQUEST_FAILED",
      "Não foi possível identificar o usuário.",
    );
  }

  if (!payload.success) {
    throw new ApiRequestError(
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.message ?? "Não foi possível identificar o usuário.",
    );
  }

  if (!response.ok) {
    throw new ApiRequestError(
      "REQUEST_FAILED",
      "Não foi possível identificar o usuário.",
    );
  }

  return payload.data;
}

export async function createSession(
  initData: string,
  signal?: AbortSignal,
): Promise<SessionCredentials> {
  const data = await requestData(
    "/auth/session",
    {
      method: "POST",
      headers: {
        "X-Telegram-Init-Data": initData,
      },
    },
    signal,
  );

  if (!isSessionCredentials(data)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A resposta da sessão é inválida.",
    );
  }

  return data;
}

export async function fetchAuthenticatedUser(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<AuthenticatedUser> {
  const data = await requestData(
    "/me",
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${sessionToken}`,
      },
    },
    signal,
  );

  if (!isAuthenticatedUser(data)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A resposta do usuário é inválida.",
    );
  }

  return data;
}

export async function completeOnboarding(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<AuthenticatedUser> {
  const payload: UpdateProfilePayload = { onboardingCompleted: true };
  const data = await requestData(
    "/me",
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
    signal,
  );

  if (!isAuthenticatedUser(data)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A resposta do usuário é inválida.",
    );
  }

  return data;
}

function authHeaders(sessionToken: string): HeadersInit {
  return { Authorization: `Bearer ${sessionToken}` };
}

export async function fetchHabits(
  sessionToken: string,
  includeArchived = false,
  signal?: AbortSignal,
): Promise<Habit[]> {
  const query = includeArchived ? "?include_archived=true" : "";
  const data = await requestData(
    `/habits${query}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.habits)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de hábitos é inválida.",
    );
  }

  if (!data.habits.every(isHabit)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de hábitos é inválida.",
    );
  }

  return data.habits;
}

export async function fetchCategories(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<Category[]> {
  const data = await requestData(
    "/categories",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.categories)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de categorias é inválida.",
    );
  }

  if (!data.categories.every(isCategory)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de categorias é inválida.",
    );
  }

  return data.categories;
}

export async function fetchHabitLibrary(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<HabitLibraryItem[]> {
  const data = await requestData(
    "/habit-library",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.library)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A biblioteca de hábitos é inválida.",
    );
  }

  if (!data.library.every(isHabitLibraryItem)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A biblioteca de hábitos é inválida.",
    );
  }

  return data.library;
}

export async function createHabit(
  sessionToken: string,
  payload: CreateHabitPayload,
  signal?: AbortSignal,
): Promise<Habit> {
  const data = await requestData(
    "/habits",
    {
      method: "POST",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
    signal,
  );

  if (!isRecord(data) || !isHabit(data.habit)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O hábito é inválido.");
  }

  return data.habit;
}

export async function updateHabit(
  sessionToken: string,
  habitId: number,
  payload: UpdateHabitPayload,
  signal?: AbortSignal,
): Promise<Habit> {
  const data = await requestData(
    `/habits/${habitId}`,
    {
      method: "PATCH",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
    signal,
  );

  if (!isRecord(data) || !isHabit(data.habit)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O hábito é inválido.");
  }

  return data.habit;
}

export async function archiveHabit(
  sessionToken: string,
  habitId: number,
  signal?: AbortSignal,
): Promise<Habit> {
  const data = await requestData(
    `/habits/${habitId}`,
    { method: "DELETE", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !isHabit(data.habit)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O hábito é inválido.");
  }

  return data.habit;
}

function isDailySummary(value: unknown): value is DailySummary {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.date === "string" &&
    Array.isArray(value.habits) &&
    isRecord(value.progress) &&
    typeof value.progress.completed === "number" &&
    typeof value.progress.scheduled === "number" &&
    typeof value.progress.percentage === "number" &&
    typeof value.progress.isComplete === "boolean"
  );
}

export async function fetchDailySummary(
  sessionToken: string,
  dateIso: string,
  signal?: AbortSignal,
): Promise<DailySummary> {
  const data = await requestData(
    `/daily-summary?date=${encodeURIComponent(dateIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isDailySummary(data)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O resumo do dia é inválido.",
    );
  }

  return data;
}

export async function putHabitLog(
  sessionToken: string,
  habitId: number,
  dateIso: string,
  status: LogStatus,
  signal?: AbortSignal,
): Promise<void> {
  await requestData(
    `/habits/${habitId}/logs/${encodeURIComponent(dateIso)}`,
    {
      method: "PUT",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
    },
    signal,
  );
}

export async function deleteHabitLog(
  sessionToken: string,
  habitId: number,
  dateIso: string,
  signal?: AbortSignal,
): Promise<void> {
  await requestData(
    `/habits/${habitId}/logs/${encodeURIComponent(dateIso)}`,
    { method: "DELETE", headers: authHeaders(sessionToken) },
    signal,
  );
}

export async function fetchCalendar(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<CalendarDay[]> {
  const data = await requestData(
    `/calendar?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.days)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O calendário é inválido.");
  }

  return data.days as CalendarDay[];
}

function isNotificationSettings(value: unknown): value is NotificationSettings {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.primaryEnabled === "boolean" &&
    typeof value.primaryTime === "string" &&
    typeof value.secondaryEnabled === "boolean" &&
    typeof value.secondaryTime === "string"
  );
}

export async function fetchNotificationSettings(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<NotificationSettings> {
  const data = await requestData(
    "/notifications/settings",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !isNotificationSettings(data.settings)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "As preferências de notificação são inválidas.",
    );
  }

  return data.settings;
}

export async function updateNotificationSettings(
  sessionToken: string,
  patch: NotificationSettingsPatch,
  signal?: AbortSignal,
): Promise<NotificationSettings> {
  const data = await requestData(
    "/notifications/settings",
    {
      method: "PUT",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(patch),
    },
    signal,
  );

  if (!isRecord(data) || !isNotificationSettings(data.settings)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "As preferências de notificação são inválidas.",
    );
  }

  return data.settings;
}

function isGamificationSummary(value: unknown): value is GamificationSummary {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.points === "number" &&
    typeof value.level === "number" &&
    typeof value.levelName === "string" &&
    typeof value.currentLevelPoints === "number" &&
    (value.nextLevelPoints === null || typeof value.nextLevelPoints === "number") &&
    (value.pointsToNextLevel === null ||
      typeof value.pointsToNextLevel === "number") &&
    typeof value.currentStreak === "number" &&
    typeof value.bestStreak === "number" &&
    typeof value.completedDays === "number"
  );
}

export async function fetchGamificationSummary(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<GamificationSummary> {
  const data = await requestData(
    "/gamification/summary",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !isGamificationSummary(data.summary)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O resumo de evolução é inválido.",
    );
  }

  return data.summary;
}

function isPointsHistoryEntry(value: unknown): value is PointsHistoryEntry {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    typeof value.eventType === "string" &&
    typeof value.points === "number" &&
    typeof value.description === "string" &&
    (value.referenceId === null || typeof value.referenceId === "string") &&
    typeof value.createdAt === "string"
  );
}

export async function fetchPointsHistory(
  sessionToken: string,
  limit = 20,
  signal?: AbortSignal,
): Promise<PointsHistoryEntry[]> {
  const data = await requestData(
    `/gamification/history?limit=${limit}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.entries)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O histórico é inválido.");
  }

  if (!data.entries.every(isPointsHistoryEntry)) {
    throw new ApiRequestError("INVALID_RESPONSE", "O histórico é inválido.");
  }

  return data.entries;
}

function isAchievement(value: unknown): value is Achievement {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.code === "string" &&
    typeof value.name === "string" &&
    typeof value.description === "string" &&
    isNullableString(value.icon) &&
    isNullableString(value.unlockedAt)
  );
}

export async function fetchAchievements(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<Achievement[]> {
  const data = await requestData(
    "/achievements",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.achievements)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de conquistas é inválida.",
    );
  }

  if (!data.achievements.every(isAchievement)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A lista de conquistas é inválida.",
    );
  }

  return data.achievements;
}

function isGoalType(value: unknown): value is GoalType {
  return value === "HABIT" || value === "WEEKLY" || value === "MONTHLY";
}

function isGoalMetric(value: unknown): value is GoalMetric {
  return (
    value === "COMPLETIONS" ||
    value === "COMPLETE_DAYS" ||
    value === "PERCENTAGE"
  );
}

function isGoalStatus(value: unknown): boolean {
  return (
    value === "IN_PROGRESS" ||
    value === "COMPLETED" ||
    value === "NOT_ACHIEVED" ||
    value === "CLOSED"
  );
}

function isGoal(value: unknown): value is Goal {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === "number" &&
    typeof value.title === "string" &&
    isGoalType(value.goalType) &&
    (value.habitId === null || typeof value.habitId === "number") &&
    typeof value.targetValue === "number" &&
    isGoalMetric(value.metric) &&
    typeof value.periodStart === "string" &&
    typeof value.periodEnd === "string" &&
    typeof value.active === "boolean" &&
    typeof value.progress === "number" &&
    typeof value.percentage === "number" &&
    isGoalStatus(value.status) &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

export async function fetchGoals(
  sessionToken: string,
  signal?: AbortSignal,
): Promise<Goal[]> {
  const data = await requestData(
    "/goals",
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.goals)) {
    throw new ApiRequestError("INVALID_RESPONSE", "A lista de metas é inválida.");
  }

  if (!data.goals.every(isGoal)) {
    throw new ApiRequestError("INVALID_RESPONSE", "A lista de metas é inválida.");
  }

  return data.goals;
}

export async function createGoal(
  sessionToken: string,
  payload: GoalPayload,
  signal?: AbortSignal,
): Promise<Goal> {
  const data = await requestData(
    "/goals",
    {
      method: "POST",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
    signal,
  );

  if (!isRecord(data) || !isGoal(data.goal)) {
    throw new ApiRequestError("INVALID_RESPONSE", "A meta é inválida.");
  }

  return data.goal;
}

export async function updateGoal(
  sessionToken: string,
  goalId: number,
  patch: GoalPatch,
  signal?: AbortSignal,
): Promise<Goal> {
  const data = await requestData(
    `/goals/${goalId}`,
    {
      method: "PATCH",
      headers: {
        ...authHeaders(sessionToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(patch),
    },
    signal,
  );

  if (!isRecord(data) || !isGoal(data.goal)) {
    throw new ApiRequestError("INVALID_RESPONSE", "A meta é inválida.");
  }

  return data.goal;
}

export async function archiveGoal(
  sessionToken: string,
  goalId: number,
  signal?: AbortSignal,
): Promise<Goal> {
  const data = await requestData(
    `/goals/${goalId}`,
    { method: "DELETE", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !isGoal(data.goal)) {
    throw new ApiRequestError("INVALID_RESPONSE", "A meta é inválida.");
  }

  return data.goal;
}

function isAnalyticsOverview(value: unknown): value is AnalyticsOverview {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (value.period === "week" || value.period === "month" || value.period === "all") &&
    typeof value.from === "string" &&
    typeof value.to === "string" &&
    typeof value.totalCompletions === "number" &&
    typeof value.totalScheduled === "number" &&
    typeof value.completeDays === "number" &&
    typeof value.consistency === "number" &&
    typeof value.activeDays === "number" &&
    typeof value.points === "number" &&
    typeof value.level === "number" &&
    typeof value.levelName === "string" &&
    typeof value.currentStreak === "number" &&
    typeof value.bestStreak === "number"
  );
}

export async function fetchAnalyticsOverview(
  sessionToken: string,
  period: "week" | "month" | "all",
  signal?: AbortSignal,
): Promise<AnalyticsOverview> {
  const data = await requestData(
    `/analytics/overview?period=${period}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !isAnalyticsOverview(data.overview)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O resumo de indicadores é inválido.",
    );
  }

  return data.overview;
}

function isDailyAnalytics(value: unknown): value is DailyAnalytics {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.date === "string" &&
    typeof value.completed === "number" &&
    typeof value.scheduled === "number" &&
    typeof value.percentage === "number" &&
    typeof value.isComplete === "boolean"
  );
}

export async function fetchAnalyticsDaily(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<DailyAnalytics[]> {
  const data = await requestData(
    `/analytics/daily?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.days)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A evolução diária é inválida.",
    );
  }

  if (!data.days.every(isDailyAnalytics)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A evolução diária é inválida.",
    );
  }

  return data.days;
}

function isHabitPerformance(value: unknown): value is HabitPerformance {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.habitId === "number" &&
    typeof value.name === "string" &&
    isNullableString(value.icon) &&
    typeof value.categoryId === "number" &&
    typeof value.categoryCode === "string" &&
    typeof value.categoryName === "string" &&
    typeof value.completions === "number" &&
    typeof value.scheduled === "number" &&
    typeof value.percentage === "number"
  );
}

export async function fetchAnalyticsHabits(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<HabitPerformance[]> {
  const data = await requestData(
    `/analytics/habits?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.habits)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O desempenho por hábito é inválido.",
    );
  }

  if (!data.habits.every(isHabitPerformance)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O desempenho por hábito é inválido.",
    );
  }

  return data.habits;
}

function isCategoryPerformance(value: unknown): value is CategoryPerformance {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.categoryId === "number" &&
    typeof value.categoryCode === "string" &&
    typeof value.categoryName === "string" &&
    isNullableString(value.icon) &&
    typeof value.completions === "number" &&
    typeof value.scheduled === "number" &&
    typeof value.percentage === "number"
  );
}

export async function fetchAnalyticsCategories(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<CategoryPerformance[]> {
  const data = await requestData(
    `/analytics/categories?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.categories)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O desempenho por categoria é inválido.",
    );
  }

  if (!data.categories.every(isCategoryPerformance)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "O desempenho por categoria é inválido.",
    );
  }

  return data.categories;
}

function isPeriodAnalytics(value: unknown): value is PeriodAnalytics {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.period === "string" &&
    typeof value.from === "string" &&
    typeof value.to === "string" &&
    typeof value.completions === "number" &&
    typeof value.completeDays === "number" &&
    typeof value.scheduled === "number" &&
    typeof value.percentage === "number"
  );
}

export async function fetchAnalyticsWeekly(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<PeriodAnalytics[]> {
  const data = await requestData(
    `/analytics/weekly?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.weeks)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A visão semanal é inválida.",
    );
  }

  if (!data.weeks.every(isPeriodAnalytics)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A visão semanal é inválida.",
    );
  }

  return data.weeks;
}

export async function fetchAnalyticsMonthly(
  sessionToken: string,
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<PeriodAnalytics[]> {
  const data = await requestData(
    `/analytics/monthly?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
    { method: "GET", headers: authHeaders(sessionToken) },
    signal,
  );

  if (!isRecord(data) || !Array.isArray(data.months)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A visão mensal é inválida.",
    );
  }

  if (!data.months.every(isPeriodAnalytics)) {
    throw new ApiRequestError(
      "INVALID_RESPONSE",
      "A visão mensal é inválida.",
    );
  }

  return data.months;
}

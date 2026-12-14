import { Hono } from "hono";

import type { Env } from "./env";
import { ApiError, methodNotAllowed } from "./lib/errors";
import { logError, logEvent, type LogContext } from "./lib/logger";
import { jsonError } from "./lib/responses";
import { applyCorsHeaders, isOriginAllowed } from "./middleware/cors";
import { handleCreateSession, handleRevokeSession } from "./routes/auth";
import { handleHealth, handleLiveness } from "./routes/health";
import {
  handleArchiveHabit,
  handleCreateHabit,
  handleGetHabit,
  handleListCategories,
  handleListHabitLibrary,
  handleListHabits,
  handleUpdateHabit,
} from "./routes/habits";
import {
  handleAnalyticsCategories,
  handleAnalyticsDaily,
  handleAnalyticsHabits,
  handleAnalyticsMonthly,
  handleAnalyticsOverview,
  handleAnalyticsWeekly,
} from "./routes/analytics";
import {
  handleGamificationSummary,
  handleListAchievements,
  handlePointsHistory,
} from "./routes/gamification";
import {
  handleArchiveGoal,
  handleCreateGoal,
  handleListGoals,
  handleUpdateGoal,
} from "./routes/goals";
import { handleMe, handleUpdateMe } from "./routes/me";
import {
  handleCalendar,
  handleDailySummary,
  handleDeleteLog,
  handleListLogs,
  handleUpsertLog,
} from "./routes/logs";
import {
  handleGetNotificationSettings,
  handleUpdateNotificationSettings,
} from "./routes/notifications";
import { handleTelegramWebhook } from "./routes/telegramWebhook";

interface AppVariables {
  requestId: string;
  startedAt: number;
  logContext: LogContext;
}

type AppEnvironment = {
  Bindings: Env;
  Variables: AppVariables;
};

const NON_READ_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

export const app = new Hono<AppEnvironment>();

function withResponseMetadata(
  response: Response,
  request: Request,
  env: Env,
  requestId: string,
): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Request-Id", requestId);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");

  if (env.APP_ENV !== "development") {
    headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  return applyCorsHeaders(
    new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    }),
    request,
    env,
  );
}

app.use("*", async (context, next) => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const logContext: LogContext = {
    requestId,
    route: context.req.path,
    method: context.req.method,
  };

  context.set("requestId", requestId);
  context.set("startedAt", startedAt);
  context.set("logContext", logContext);

  if (!isOriginAllowed(context.req.raw, context.env)) {
    throw new ApiError(403, "FORBIDDEN_ORIGIN", "Origem não permitida.");
  }

  await next();

  const response = withResponseMetadata(
    context.res,
    context.req.raw,
    context.env,
    requestId,
  );

  context.res = response;
  logEvent(logContext, "request_completed", {
    status: response.status,
    durationMs: Date.now() - startedAt,
  });
});

app.onError((error, context) => {
  const requestId = context.get("requestId") ?? crypto.randomUUID();
  const logContext = context.get("logContext") ?? {
    requestId,
    route: context.req.path,
    method: context.req.method,
  };
  const startedAt = context.get("startedAt") ?? Date.now();

  if (error instanceof ApiError) {
    logEvent(logContext, "request_rejected", {
      status: error.status,
      errorCode: error.code,
      durationMs: Date.now() - startedAt,
    });

    const response = jsonError(error.code, error.message, error.status);
    return withResponseMetadata(
      response,
      context.req.raw,
      context.env,
      requestId,
    );
  }

  logError(logContext, "request_failed", "INTERNAL_ERROR", {
    errorName: error instanceof Error ? error.name : "UnknownError",
    durationMs: Date.now() - startedAt,
  });

  const response = jsonError("INTERNAL_ERROR", "Erro interno.", 500);
  return withResponseMetadata(response, context.req.raw, context.env, requestId);
});

app.notFound((context) => {
  const requestId = context.get("requestId") ?? crypto.randomUUID();
  const logContext = context.get("logContext") ?? {
    requestId,
    route: context.req.path,
    method: context.req.method,
  };
  const startedAt = context.get("startedAt") ?? Date.now();
  const response = jsonError("NOT_FOUND", "Recurso não encontrado.", 404);

  logEvent(logContext, "request_rejected", {
    status: 404,
    errorCode: "NOT_FOUND",
    durationMs: Date.now() - startedAt,
  });

  return withResponseMetadata(
    response,
    context.req.raw,
    context.env,
    requestId,
  );
});

app.options("*", (context) => context.body(null, 204));

app.get("/api/v1/health", (context) => handleHealth(context.env));

app.get("/api/v1/live", () => handleLiveness());

app.post("/api/v1/auth/session", (context) =>
  handleCreateSession(context.req.raw, context.env),
);

app.delete("/api/v1/auth/session", (context) =>
  handleRevokeSession(context.req.raw, context.env),
);

app.get("/api/v1/me", (context) => handleMe(context.req.raw, context.env));

app.patch("/api/v1/me", (context) =>
  handleUpdateMe(context.req.raw, context.env),
);

app.get("/api/v1/categories", (context) =>
  handleListCategories(context.req.raw, context.env),
);

app.get("/api/v1/habit-library", (context) =>
  handleListHabitLibrary(context.req.raw, context.env),
);

app.get("/api/v1/habits", (context) =>
  handleListHabits(context.req.raw, context.env),
);

app.post("/api/v1/habits", (context) =>
  handleCreateHabit(context.req.raw, context.env),
);

app.get("/api/v1/habits/:habitId", (context) =>
  handleGetHabit(context.req.raw, context.env, context.req.param("habitId")),
);

app.patch("/api/v1/habits/:habitId", (context) =>
  handleUpdateHabit(context.req.raw, context.env, context.req.param("habitId")),
);

app.delete("/api/v1/habits/:habitId", (context) =>
  handleArchiveHabit(context.req.raw, context.env, context.req.param("habitId")),
);

app.get("/api/v1/logs", (context) =>
  handleListLogs(context.req.raw, context.env),
);

app.get("/api/v1/daily-summary", (context) =>
  handleDailySummary(context.req.raw, context.env),
);

app.get("/api/v1/calendar", (context) =>
  handleCalendar(context.req.raw, context.env),
);

app.get("/api/v1/notifications/settings", (context) =>
  handleGetNotificationSettings(context.req.raw, context.env),
);

app.put("/api/v1/notifications/settings", (context) =>
  handleUpdateNotificationSettings(context.req.raw, context.env),
);

app.get("/api/v1/gamification/summary", (context) =>
  handleGamificationSummary(context.req.raw, context.env),
);

app.get("/api/v1/gamification/history", (context) =>
  handlePointsHistory(context.req.raw, context.env),
);

app.get("/api/v1/achievements", (context) =>
  handleListAchievements(context.req.raw, context.env),
);

app.get("/api/v1/goals", (context) => handleListGoals(context.req.raw, context.env));

app.post("/api/v1/goals", (context) =>
  handleCreateGoal(context.req.raw, context.env),
);

app.patch("/api/v1/goals/:goalId", (context) =>
  handleUpdateGoal(context.req.raw, context.env, context.req.param("goalId")),
);

app.delete("/api/v1/goals/:goalId", (context) =>
  handleArchiveGoal(context.req.raw, context.env, context.req.param("goalId")),
);

app.get("/api/v1/analytics/overview", (context) =>
  handleAnalyticsOverview(context.req.raw, context.env),
);

app.get("/api/v1/analytics/daily", (context) =>
  handleAnalyticsDaily(context.req.raw, context.env),
);

app.get("/api/v1/analytics/habits", (context) =>
  handleAnalyticsHabits(context.req.raw, context.env),
);

app.get("/api/v1/analytics/categories", (context) =>
  handleAnalyticsCategories(context.req.raw, context.env),
);

app.get("/api/v1/analytics/weekly", (context) =>
  handleAnalyticsWeekly(context.req.raw, context.env),
);

app.get("/api/v1/analytics/monthly", (context) =>
  handleAnalyticsMonthly(context.req.raw, context.env),
);

app.put("/api/v1/habits/:habitId/logs/:date", (context) =>
  handleUpsertLog(
    context.req.raw,
    context.env,
    context.req.param("habitId"),
    context.req.param("date"),
  ),
);

app.delete("/api/v1/habits/:habitId/logs/:date", (context) =>
  handleDeleteLog(
    context.req.raw,
    context.env,
    context.req.param("habitId"),
    context.req.param("date"),
  ),
);

app.post("/api/v1/telegram/webhook", (context) =>
  handleTelegramWebhook(context.req.raw, context.env),
);

app.on(NON_READ_METHODS, "/api/v1/health", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "DELETE"], "/api/v1/me", () => {
  throw methodNotAllowed("GET, PATCH");
});

app.on(["GET", "PUT", "PATCH", "DELETE"], "/api/v1/telegram/webhook", () => {
  throw methodNotAllowed("POST");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/categories", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/habit-library", () => {
  throw methodNotAllowed("GET");
});

app.on(["PUT", "PATCH", "DELETE"], "/api/v1/habits", () => {
  throw methodNotAllowed("GET, POST");
});

app.on(["POST", "PUT", "DELETE"], "/api/v1/habits/:habitId", () => {
  throw methodNotAllowed("GET, PATCH, DELETE");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/logs", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/daily-summary", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/calendar", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PATCH", "DELETE"], "/api/v1/notifications/settings", () => {
  throw methodNotAllowed("GET, PUT");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/gamification/summary", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/gamification/history", () => {
  throw methodNotAllowed("GET");
});

app.on(["POST", "PUT", "PATCH", "DELETE"], "/api/v1/achievements", () => {
  throw methodNotAllowed("GET");
});

app.on(["PUT", "PATCH", "DELETE"], "/api/v1/goals", () => {
  throw methodNotAllowed("GET, POST");
});

app.on(["POST", "PUT", "DELETE"], "/api/v1/goals/:goalId", () => {
  throw methodNotAllowed("GET, PATCH, DELETE");
});

app.on(
  ["POST", "PUT", "PATCH", "DELETE"],
  "/api/v1/analytics/:analytics",
  () => {
    throw methodNotAllowed("GET");
  },
);

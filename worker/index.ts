import type { Env } from "./env";
import { ApiError, methodNotAllowed } from "./lib/errors";
import { logError, logEvent, type LogContext } from "./lib/logger";
import { jsonError } from "./lib/responses";
import { applyCorsHeaders, isOriginAllowed } from "./middleware/cors";
import { handleHealth } from "./routes/health";
import { handleMe } from "./routes/me";
import { handleTelegramWebhook } from "./routes/telegramWebhook";

const API_PREFIX = "/api/v1";

async function routeRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (!pathname.startsWith(API_PREFIX)) {
    throw new ApiError(404, "NOT_FOUND", "Recurso não encontrado.");
  }

  const route = pathname.slice(API_PREFIX.length) || "/";

  switch (route) {
    case "/health": {
      if (request.method !== "GET") {
        throw methodNotAllowed("GET");
      }
      return handleHealth();
    }
    case "/me": {
      if (request.method !== "GET") {
        throw methodNotAllowed("GET");
      }
      return handleMe(request, env);
    }
    case "/telegram/webhook": {
      if (request.method !== "POST") {
        throw methodNotAllowed("POST");
      }
      return handleTelegramWebhook(request, env);
    }
    default:
      throw new ApiError(404, "NOT_FOUND", "Recurso não encontrado.");
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = crypto.randomUUID();
    const context: LogContext = {
      requestId,
      route: new URL(request.url).pathname,
    };

    try {
      if (!isOriginAllowed(request, env)) {
        throw new ApiError(403, "FORBIDDEN_ORIGIN", "Origem não permitida.");
      }

      if (request.method === "OPTIONS") {
        return applyCorsHeaders(new Response(null, { status: 204 }), request, env);
      }

      const response = await routeRequest(request, env);
      logEvent(context, "request_completed", { status: response.status });

      return applyCorsHeaders(response, request, env);
    } catch (error) {
      if (error instanceof ApiError) {
        logEvent(context, "request_rejected", {
          status: error.status,
          errorCode: error.code,
        });

        return applyCorsHeaders(
          jsonError(error.code, error.message, error.status),
          request,
          env,
        );
      }

      logError(context, "request_failed", "INTERNAL_ERROR");

      return applyCorsHeaders(
        jsonError("INTERNAL_ERROR", "Erro interno.", 500),
        request,
        env,
      );
    }
  },
} satisfies ExportedHandler<Env>;

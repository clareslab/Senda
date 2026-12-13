import type { Env } from "../env";

export function getAllowedOrigins(env: Env): string[] {
  const configured = (env.CORS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const origins = new Set(configured);

  if (env.APP_BASE_URL) {
    try {
      origins.add(new URL(env.APP_BASE_URL).origin);
    } catch {
      return Array.from(origins);
    }
  }

  return Array.from(origins);
}

export function isOriginAllowed(request: Request, env: Env): boolean {
  const origin = request.headers.get("Origin");

  if (!origin) {
    return true;
  }

  return getAllowedOrigins(env).includes(origin);
}

export function applyCorsHeaders(
  response: Response,
  request: Request,
  env: Env,
): Response {
  const origin = request.headers.get("Origin");

  if (!origin || !getAllowedOrigins(env).includes(origin)) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Max-Age", "600");
  headers.set("Vary", "Origin");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

import { env } from "cloudflare:workers";

import type { Env } from "../../worker/env";

export const TEST_BOT_TOKEN = "123456789:TEST_ONLY_BOT_TOKEN";
export const TEST_WEBHOOK_SECRET = "test-webhook-secret";
export const TEST_APP_BASE_URL = "https://mini-app.example.test";

export function createTestEnv(overrides: Partial<Env> = {}): Env {
  const baseEnv = env as unknown as Env;

  return {
    ...baseEnv,
    TELEGRAM_BOT_TOKEN: TEST_BOT_TOKEN,
    TELEGRAM_BOT_USERNAME: "test_bot",
    APP_BASE_URL: TEST_APP_BASE_URL,
    TELEGRAM_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    TELEGRAM_AUTH_MAX_AGE_SECONDS: "86400",
    CORS_ALLOWED_ORIGINS: TEST_APP_BASE_URL,
    ...overrides,
  };
}

export interface ApiRequestOptions {
  method?: string;
  initData?: string;
  origin?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export function apiRequest(
  path: string,
  options: ApiRequestOptions = {},
): Request {
  const headers = new Headers(options.headers);

  if (options.initData) {
    headers.set("Authorization", `tma ${options.initData}`);
  }

  if (options.origin) {
    headers.set("Origin", options.origin);
  }

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  return new Request(`https://api.example.test${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

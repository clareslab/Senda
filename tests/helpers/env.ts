import { env } from "cloudflare:workers";

import type { Env } from "../../worker/env";
import worker from "../../worker/index";

export const TEST_BOT_TOKEN = "123456789:TEST_ONLY_BOT_TOKEN";
export const TEST_WEBHOOK_SECRET = "test-webhook-secret";
export const TEST_APP_BASE_URL = "https://mini-app.example.test";

export function createTestEnv(overrides: Partial<Env> = {}): Env {
  const baseEnv = env as unknown as Env;

  return {
    ...baseEnv,
    APP_ENV: "development",
    TELEGRAM_BOT_TOKEN: TEST_BOT_TOKEN,
    TELEGRAM_BOT_USERNAME: "test_bot",
    APP_BASE_URL: TEST_APP_BASE_URL,
    TELEGRAM_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
    CORS_ALLOWED_ORIGINS: TEST_APP_BASE_URL,
    ...overrides,
  };
}

export interface ApiRequestOptions {
  method?: string;
  initData?: string;
  sessionToken?: string;
  authorization?: string;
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
    headers.set("X-Telegram-Init-Data", options.initData);
  }

  if (options.sessionToken) {
    headers.set("Authorization", `Bearer ${options.sessionToken}`);
  }

  if (options.authorization) {
    headers.set("Authorization", options.authorization);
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

export async function createTestSession(
  initData: string,
  overrides: Partial<Env> = {},
): Promise<string> {
  const response = await worker.fetch(
    apiRequest("/api/v1/auth/session", {
      method: "POST",
      initData,
    }),
    createTestEnv(overrides),
  );
  const payload = (await response.json()) as {
    success: boolean;
    data?: { token?: string };
    error?: { message?: string };
  };

  if (!response.ok || !payload.success || !payload.data?.token) {
    throw new Error(payload.error?.message ?? "Não foi possível criar a sessão.");
  }

  return payload.data.token;
}

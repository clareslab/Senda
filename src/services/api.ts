import type {
  ApiResponse,
  AuthenticatedUser,
  SessionCredentials,
  UpdateProfilePayload,
} from "../../shared/types/api";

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

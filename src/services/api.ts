import type { ApiResponse, AuthenticatedUser } from "../../shared/types/api";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "/api/v1").replace(
  /\/+$/,
  "",
);

export class ApiRequestError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.code = code;
  }
}

export async function fetchAuthenticatedUser(
  initData: string,
  signal?: AbortSignal,
): Promise<AuthenticatedUser> {
  const response = await fetch(`${API_BASE_URL}/me`, {
    method: "GET",
    headers: {
      Authorization: `tma ${initData}`,
    },
    ...(signal ? { signal } : {}),
  });

  let payload: ApiResponse<AuthenticatedUser> | null = null;

  try {
    payload = (await response.json()) as ApiResponse<AuthenticatedUser>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload || !payload.success) {
    throw new ApiRequestError(
      payload?.error?.code ?? "REQUEST_FAILED",
      payload?.error?.message ?? "Não foi possível identificar o usuário.",
    );
  }

  return payload.data;
}

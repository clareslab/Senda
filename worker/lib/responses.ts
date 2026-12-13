import type { ApiFailure, ApiSuccess } from "../../shared/types/api";

export function jsonSuccess<TData>(data: TData, init?: ResponseInit): Response {
  const body: ApiSuccess<TData> = { success: true, data, error: null };
  return Response.json(body, init);
}

export function jsonError(
  code: string,
  message: string,
  status: number,
  init?: ResponseInit,
): Response {
  const body: ApiFailure = { success: false, data: null, error: { code, message } };
  return Response.json(body, { ...init, status });
}

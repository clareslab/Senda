import { ApiError } from "./errors";

export function extractBearerToken(request: Request): string {
  const header = request.headers.get("Authorization")?.trim();

  if (!header) {
    throw new ApiError(401, "AUTH_REQUIRED", "Sessão obrigatória.");
  }

  const separatorIndex = header.indexOf(" ");

  if (separatorIndex < 0) {
    throw new ApiError(401, "SESSION_INVALID", "Sessão inválida.");
  }

  const scheme = header.slice(0, separatorIndex);
  const token = header.slice(separatorIndex + 1).trim();

  if (scheme.toLowerCase() !== "bearer" || !token) {
    throw new ApiError(401, "SESSION_INVALID", "Sessão inválida.");
  }

  return token;
}

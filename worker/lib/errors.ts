export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function methodNotAllowed(allowed: string): ApiError {
  return new ApiError(
    405,
    "METHOD_NOT_ALLOWED",
    `Método não permitido. Use ${allowed}.`,
  );
}

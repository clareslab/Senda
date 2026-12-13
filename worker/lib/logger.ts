export interface LogContext {
  requestId: string;
  route: string;
  method: string;
}

export type LogDetails = Record<string, string | number | boolean | null>;

const SENSITIVE_DETAIL_PATTERN =
  /(authorization|initdata|token|secret|password|credential|hash)/i;

function sanitizeDetails(details: LogDetails): LogDetails {
  const sanitized: LogDetails = {};

  for (const [key, value] of Object.entries(details)) {
    if (!SENSITIVE_DETAIL_PATTERN.test(key)) {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

export function logEvent(
  context: LogContext,
  event: string,
  details: LogDetails = {},
): void {
  console.log(
    JSON.stringify({
      ...sanitizeDetails(details),
      level: "info",
      requestId: context.requestId,
      route: context.route,
      method: context.method,
      event,
    }),
  );
}

export function logError(
  context: LogContext,
  event: string,
  errorCode: string,
  details: LogDetails = {},
): void {
  console.error(
    JSON.stringify({
      ...sanitizeDetails(details),
      level: "error",
      requestId: context.requestId,
      route: context.route,
      method: context.method,
      event,
      errorCode,
    }),
  );
}

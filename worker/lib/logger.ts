export interface LogContext {
  requestId: string;
  route: string;
}

export type LogDetails = Record<string, string | number | boolean | null>;

export function logEvent(
  context: LogContext,
  event: string,
  details: LogDetails = {},
): void {
  console.log(
    JSON.stringify({
      level: "info",
      requestId: context.requestId,
      route: context.route,
      event,
      ...details,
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
      level: "error",
      requestId: context.requestId,
      route: context.route,
      event,
      errorCode,
      ...details,
    }),
  );
}

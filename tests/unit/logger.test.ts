import { afterEach, describe, expect, it, vi } from "vitest";

import { logError, logEvent } from "../../worker/lib/logger";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("logs estruturados", () => {
  it("mantém campos canônicos imunes a details", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

    logEvent(
      { requestId: "canonical-id", route: "/api/v1/me", method: "GET" },
      "canonical-event",
      {
        requestId: "overridden-id",
        level: "error",
        event: "overridden-event",
        status: 200,
      },
    );

    const entry = JSON.parse(String(logSpy.mock.calls[0][0]));
    expect(entry).toMatchObject({
      level: "info",
      requestId: "canonical-id",
      route: "/api/v1/me",
      method: "GET",
      event: "canonical-event",
      status: 200,
    });
  });

  it("remove campos sensíveis dos detalhes", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

    logEvent(
      { requestId: "canonical-id", route: "/api/v1/me", method: "GET" },
      "request_completed",
      {
        token: "raw-token",
        initData: "raw-init-data",
        authorization: "Bearer secret",
        errorHash: "private-hash",
        status: 200,
      },
    );

    const entry = JSON.parse(String(logSpy.mock.calls[0][0]));
    expect(entry).not.toHaveProperty("token");
    expect(entry).not.toHaveProperty("initData");
    expect(entry).not.toHaveProperty("authorization");
    expect(entry).not.toHaveProperty("errorHash");
    expect(entry.status).toBe(200);
  });

  it("preserva código e causa categorizada sem stack", () => {
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    logError(
      { requestId: "canonical-id", route: "/api/v1/me", method: "GET" },
      "request_failed",
      "INTERNAL_ERROR",
      { errorName: "TypeError", durationMs: 12 },
    );

    const entry = JSON.parse(String(errorSpy.mock.calls[0][0]));
    expect(entry).toMatchObject({
      level: "error",
      errorCode: "INTERNAL_ERROR",
      errorName: "TypeError",
      durationMs: 12,
    });
    expect(entry).not.toHaveProperty("stack");
  });
});

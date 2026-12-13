import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";

import worker from "../../worker/index";
import { hashSessionToken } from "../../worker/services/sessions";
import {
  apiRequest,
  createTestEnv,
  createTestSession,
} from "../helpers/env";
import { buildInitData } from "../helpers/telegram";

const testEnv = createTestEnv();

interface SessionRow {
  token_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

function getDatabase(): D1Database {
  return (env as unknown as { DB: D1Database }).DB;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sessões de autenticação", () => {
  it("persiste somente o hash do token opaco", async () => {
    const initData = await buildInitData({
      user: { id: 5001, first_name: "Ana" },
    });
    const token = await createTestSession(initData);
    const row = await getDatabase()
      .prepare(
        `SELECT token_hash, user_id, created_at, expires_at, revoked_at
         FROM auth_sessions
         WHERE token_hash = ?`,
      )
      .bind(await hashSessionToken(token))
      .first<SessionRow>();

    expect(row).not.toBeNull();
    expect(row?.token_hash).toBe(await hashSessionToken(token));
    expect(row?.token_hash).not.toBe(token);
    expect(row?.token_hash).toHaveLength(64);
    expect(JSON.stringify(row)).not.toContain(token);
    expect(JSON.stringify(row)).not.toContain(initData);
  });

  it("recusa uma sessão expirada", async () => {
    const initData = await buildInitData({
      user: { id: 5002, first_name: "Bruno" },
    });
    const token = await createTestSession(initData);

    await getDatabase()
      .prepare("UPDATE auth_sessions SET expires_at = ? WHERE token_hash = ?")
      .bind("2000-01-01T00:00:00.000Z", await hashSessionToken(token))
      .run();

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { sessionToken: token }),
      testEnv,
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "SESSION_INVALID" },
    });
  });

  it("revoga uma sessão e impede seu uso posterior", async () => {
    const initData = await buildInitData({
      user: { id: 5003, first_name: "Carla" },
    });
    const token = await createTestSession(initData);

    const revokeResponse = await worker.fetch(
      apiRequest("/api/v1/auth/session", {
        method: "DELETE",
        sessionToken: token,
      }),
      testEnv,
    );

    expect(revokeResponse.status).toBe(200);
    await expect(revokeResponse.json()).resolves.toMatchObject({
      success: true,
      data: { revoked: true },
    });

    const response = await worker.fetch(
      apiRequest("/api/v1/me", { sessionToken: token }),
      testEnv,
    );

    expect(response.status).toBe(401);

    const row = await getDatabase()
      .prepare(
        "SELECT revoked_at FROM auth_sessions WHERE token_hash = ?",
      )
      .bind(await hashSessionToken(token))
      .first<{ revoked_at: string | null }>();

    expect(row?.revoked_at).not.toBeNull();
  });

  it("não registra initData nos logs", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const initData = await buildInitData({
      user: { id: 5004, first_name: "Diego" },
    });

    await createTestSession(initData);

    const logged = [logSpy, errorSpy]
      .flatMap((spy) => spy.mock.calls)
      .map((call) => JSON.stringify(call))
      .join("\n");

    expect(logged).not.toContain(initData);
    expect(logged).not.toContain("auth_date");
  });
});

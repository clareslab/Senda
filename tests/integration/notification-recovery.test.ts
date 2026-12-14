import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";

import { addDays } from "../../shared/lib/dates";
import { runNotificationRoutine } from "../../worker/scheduled";
import worker from "../../worker/index";
import { apiRequest, createTestEnv, createTestSession } from "../helpers/env";
import { buildInitData, TEST_BOT_TOKEN } from "../helpers/telegram";

const testEnv = createTestEnv();

interface HistoryRow {
  notification_type: string;
  status: string;
  error_message: string | null;
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Rec" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

async function setSettings(
  sessionToken: string,
  settings: Record<string, unknown>,
): Promise<void> {
  await worker.fetch(
    apiRequest("/api/v1/notifications/settings", {
      method: "PUT",
      sessionToken,
      body: settings,
    }),
    testEnv,
  );
}

async function createHabit(sessionToken: string): Promise<void> {
  await worker.fetch(
    apiRequest("/api/v1/habits", {
      method: "POST",
      sessionToken,
      body: {
        name: "Caminhar",
        categoryId: 1,
        frequencyType: "DAILY",
        startDate: addDays(new Date().toISOString().slice(0, 10), 0),
      },
    }),
    testEnv,
  );
}

async function userIdFor(telegramId: number): Promise<number> {
  const db = (env as unknown as { DB: D1Database }).DB;
  const row = await db
    .prepare("SELECT id FROM users WHERE telegram_id = ?")
    .bind(String(telegramId))
    .first<{ id: number }>();

  if (!row) {
    throw new Error("usuário de teste não encontrado");
  }

  return row.id;
}

async function listHistory(userId: number): Promise<HistoryRow[]> {
  const db = (env as unknown as { DB: D1Database }).DB;
  const rows = await db
    .prepare(
      `SELECT notification_type, status, error_message
       FROM notification_history
       WHERE user_id = ?
       ORDER BY id`,
    )
    .bind(userId)
    .all<HistoryRow>();

  return rows.results;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function countCallsFor(
  sendMessage: ReturnType<typeof vi.fn>,
  chatId: number,
): number {
  return sendMessage.mock.calls.filter((call) => {
    const init = call[1] as RequestInit;
    const payload = JSON.parse(String(init.body)) as { chat_id: number };

    return payload.chat_id === chatId;
  }).length;
}

describe("recuperação de notificações", () => {
  it("reenvia após falha dentro da janela de recuperação", async () => {
    const telegramId = 6101;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken);

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: false }), { status: 403 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    const userId = await userIdFor(telegramId);
    const failed = await listHistory(userId);

    expect(failed[0]).toMatchObject({
      notification_type: "PRIMARY",
      status: "FAILED",
    });

    const recovered = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", recovered);

    const second = await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:05:00.000Z"),
    });

    expect(second.sent).toBe(1);
    expect(recovered).toHaveBeenCalledTimes(1);

    const history = await listHistory(userId);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      notification_type: "PRIMARY",
      status: "SENT",
    });
  });

  it("não reenvia fora da janela de recuperação", async () => {
    const telegramId = 6102;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken);

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: false }), { status: 403 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    const recovered = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", recovered);

    const second = await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:45:00.000Z"),
    });

    expect(second.sent).toBe(0);
    expect(second.failed).toBe(0);
    expect(recovered).not.toHaveBeenCalled();

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history[0]).toMatchObject({ status: "FAILED" });
  });

  it("não duplica envio já concluído durante a janela de recuperação", async () => {
    const telegramId = 6103;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken);

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    const second = await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:10:00.000Z"),
    });

    expect(second.sent).toBe(0);
    expect(countCallsFor(sendMessage, telegramId)).toBe(1);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ status: "SENT" });
  });

  it("mantém o histórico único quando o cron reexecuta no mesmo horário", async () => {
    const telegramId = 6104;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken);

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });
    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });
    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, telegramId)).toBe(1);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ status: "SENT" });
  });
});

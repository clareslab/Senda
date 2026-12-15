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
  notification_date: string;
  status: string;
}

async function sessionFor(telegramId: number): Promise<string> {
  const initData = await buildInitData({
    user: { id: telegramId, first_name: "Ana" },
    botToken: TEST_BOT_TOKEN,
  });

  return createTestSession(initData);
}

async function createHabit(
  sessionToken: string,
  body: Record<string, unknown>,
): Promise<number> {
  const response = await worker.fetch(
    apiRequest("/api/v1/habits", { method: "POST", sessionToken, body }),
    testEnv,
  );
  const payload = (await response.json()) as {
    data: { habit: { id: number } };
  };

  return payload.data.habit.id;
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

async function listHistory(userId: number): Promise<HistoryRow[]> {
  const db = (env as unknown as { DB: D1Database }).DB;
  const rows = await db
    .prepare(
      `SELECT notification_type, notification_date, status
       FROM notification_history
       WHERE user_id = ?
       ORDER BY id`,
    )
    .bind(userId)
    .all<HistoryRow>();

  return rows.results;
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rotina de notificações", () => {
  it("envia a notificação principal uma única vez por dia", async () => {
    const telegramId = 6001;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken, {
      name: "Caminhar",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(new Date().toISOString().slice(0, 10), 0),
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    const now = new Date("2026-12-16T11:00:00.000Z");
    const first = await runNotificationRoutine(testEnv, { now });

    expect(first.sent).toBeGreaterThanOrEqual(1);
    expect(countCallsFor(sendMessage, telegramId)).toBe(1);

    const second = await runNotificationRoutine(testEnv, { now });

    expect(countCallsFor(sendMessage, telegramId)).toBe(1);
    expect(second.sent).toBe(0);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      notification_type: "PRIMARY",
      status: "SENT",
    });
  });

  it("não envia para usuários de outro horário", async () => {
    const telegramId = 6002;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "14:00",
      secondaryEnabled: false,
      secondaryTime: "08:00",
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, telegramId)).toBe(0);
  });

  it("não faz nada fora dos horários padronizados", async () => {
    const telegramId = 6007;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    const result = await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T15:00:00.000Z"),
    });

    expect(result.processed).toBe(0);
    expect(result.sent).toBe(0);
    expect(sendMessage).not.toHaveBeenCalled();

    const userId = await userIdFor(telegramId);

    expect(await listHistory(userId)).toHaveLength(0);
  });

  it("processa apenas os usuários do horário atual", async () => {
    const firstTelegramId = 6008;
    const secondTelegramId = 6009;
    const firstSession = await sessionFor(firstTelegramId);
    const secondSession = await sessionFor(secondTelegramId);

    await setSettings(firstSession, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });
    await setSettings(secondSession, {
      primaryEnabled: true,
      primaryTime: "14:00",
      secondaryEnabled: false,
      secondaryTime: "08:00",
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, firstTelegramId)).toBe(1);
    expect(countCallsFor(sendMessage, secondTelegramId)).toBe(0);
  });

  it("ignora a secundária quando não há hábitos pendentes", async () => {
    const telegramId = 6003;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: false,
      primaryTime: "08:00",
      secondaryEnabled: true,
      secondaryTime: "20:00",
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T23:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, telegramId)).toBe(0);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history[0]).toMatchObject({
      notification_type: "SECONDARY",
      status: "SKIPPED",
    });
  });

  it("envia a secundária quando há hábitos pendentes", async () => {
    const telegramId = 6004;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: false,
      primaryTime: "08:00",
      secondaryEnabled: true,
      secondaryTime: "20:00",
    });
    await createHabit(sessionToken, {
      name: "Beber água",
      categoryId: 1,
      frequencyType: "DAILY",
      startDate: addDays(new Date().toISOString().slice(0, 10), 0),
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T23:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, telegramId)).toBe(1);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history[0]).toMatchObject({
      notification_type: "SECONDARY",
      status: "SENT",
    });
  });

  it("registra falha quando o Telegram recusa a mensagem", async () => {
    const telegramId = 6005;
    const sessionToken = await sessionFor(telegramId);
    await setSettings(sessionToken, {
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "20:00",
    });

    const sendMessage = vi.fn(
      async () => new Response(JSON.stringify({ ok: false }), { status: 403 }),
    );
    vi.stubGlobal("fetch", sendMessage);

    await runNotificationRoutine(testEnv, {
      now: new Date("2026-12-16T11:00:00.000Z"),
    });

    expect(countCallsFor(sendMessage, telegramId)).toBe(1);

    const userId = await userIdFor(telegramId);
    const history = await listHistory(userId);

    expect(history[0]).toMatchObject({
      notification_type: "PRIMARY",
      status: "FAILED",
    });
  });
});

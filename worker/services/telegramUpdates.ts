const PROCESSING_TIMEOUT_MS = 60_000;

export type TelegramUpdateStatus = "PROCESSING" | "COMPLETED" | "FAILED";

export interface TelegramUpdateRow {
  update_id: number;
  status: TelegramUpdateStatus;
  attempts: number;
  processing_token: string | null;
  processing_started_at: string | null;
  completed_at: string | null;
  last_error_code: string | null;
  created_at: string;
  updated_at: string;
}

export type TelegramUpdateClaim =
  | { kind: "claimed"; token: string }
  | { kind: "completed" }
  | { kind: "processing" };

export async function claimTelegramUpdate(
  db: D1Database,
  updateId: number,
  now: Date = new Date(),
): Promise<TelegramUpdateClaim> {
  const ownerToken = crypto.randomUUID();
  const nowIso = now.toISOString();
  const staleBefore = new Date(
    now.getTime() - PROCESSING_TIMEOUT_MS,
  ).toISOString();
  const claimed = await db
    .prepare(
      `INSERT INTO telegram_updates (
         update_id,
         status,
         attempts,
         processing_token,
         processing_started_at,
         completed_at,
         last_error_code,
         created_at,
         updated_at
       ) VALUES (?, 'PROCESSING', 1, ?, ?, NULL, NULL, ?, ?)
       ON CONFLICT(update_id) DO UPDATE SET
         status = 'PROCESSING',
         attempts = telegram_updates.attempts + 1,
         processing_token = excluded.processing_token,
         processing_started_at = excluded.processing_started_at,
         completed_at = NULL,
         last_error_code = NULL,
         updated_at = excluded.updated_at
       WHERE telegram_updates.status = 'FAILED'
          OR (
            telegram_updates.status = 'PROCESSING'
            AND telegram_updates.processing_started_at < ?
          )
       RETURNING processing_token`,
    )
    .bind(
      updateId,
      ownerToken,
      nowIso,
      nowIso,
      nowIso,
      staleBefore,
    )
    .first<{ processing_token: string }>();

  if (claimed?.processing_token === ownerToken) {
    return { kind: "claimed", token: ownerToken };
  }

  const existing = await db
    .prepare(
      `SELECT update_id, status, attempts, processing_token,
              processing_started_at, completed_at, last_error_code,
              created_at, updated_at
       FROM telegram_updates
       WHERE update_id = ?`,
    )
    .bind(updateId)
    .first<TelegramUpdateRow>();

  if (existing?.status === "COMPLETED") {
    return { kind: "completed" };
  }

  if (existing?.status === "PROCESSING") {
    return { kind: "processing" };
  }

  throw new Error("Não foi possível reivindicar a atualização do Telegram.");
}

export async function completeTelegramUpdate(
  db: D1Database,
  updateId: number,
  processingToken: string,
  now: Date = new Date(),
): Promise<void> {
  const result = await db
    .prepare(
      `UPDATE telegram_updates
       SET status = 'COMPLETED',
           completed_at = ?,
           processing_token = NULL,
           processing_started_at = NULL,
           last_error_code = NULL,
           updated_at = ?
       WHERE update_id = ?
         AND status = 'PROCESSING'
         AND processing_token = ?`,
    )
    .bind(now.toISOString(), now.toISOString(), updateId, processingToken)
    .run();

  if ((result.meta.changes ?? 0) !== 1) {
    throw new Error("A atualização do Telegram perdeu o processamento.");
  }
}

export async function failTelegramUpdate(
  db: D1Database,
  updateId: number,
  processingToken: string,
  errorCode: string,
  now: Date = new Date(),
): Promise<void> {
  const result = await db
    .prepare(
      `UPDATE telegram_updates
       SET status = 'FAILED',
           last_error_code = ?,
           processing_token = NULL,
           processing_started_at = NULL,
           updated_at = ?
       WHERE update_id = ?
         AND status = 'PROCESSING'
         AND processing_token = ?`,
    )
    .bind(
      errorCode.slice(0, 64),
      now.toISOString(),
      updateId,
      processingToken,
    )
    .run();

  if ((result.meta.changes ?? 0) !== 1) {
    throw new Error("A atualização do Telegram perdeu o processamento.");
  }
}

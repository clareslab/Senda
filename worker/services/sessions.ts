const encoder = new TextEncoder();

export const SESSION_TTL_SECONDS = 30 * 60;
export const SESSION_TOKEN_BYTES = 32;
export const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface SessionRow {
  id: number;
  token_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface CreatedSession {
  token: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
}

export interface CreateSessionOptions {
  now?: Date;
  token?: string;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function generateSessionToken(): string {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES)));
}

export function isSessionTokenValidFormat(token: string): boolean {
  return SESSION_TOKEN_PATTERN.test(token);
}

export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function createSession(
  db: D1Database,
  userId: number,
  options: CreateSessionOptions = {},
): Promise<CreatedSession> {
  const now = options.now ?? new Date();
  const token = options.token ?? generateSessionToken();

  if (!isSessionTokenValidFormat(token)) {
    throw new Error("Token de sessão inválido.");
  }

  const tokenHash = await hashSessionToken(token);
  const createdAt = now.toISOString();
  const expiresAt = new Date(
    now.getTime() + SESSION_TTL_SECONDS * 1000,
  ).toISOString();

  await db
    .prepare(
      `INSERT INTO auth_sessions (
         token_hash,
         user_id,
         created_at,
         expires_at,
         revoked_at
       ) VALUES (?, ?, ?, ?, NULL)`,
    )
    .bind(tokenHash, userId, createdAt, expiresAt)
    .run();

  return { token, tokenHash, createdAt, expiresAt };
}

export async function findValidSession(
  db: D1Database,
  token: string,
  now: Date = new Date(),
): Promise<SessionRow | null> {
  if (!isSessionTokenValidFormat(token)) {
    return null;
  }

  const tokenHash = await hashSessionToken(token);
  const row = await db
    .prepare(
      `SELECT id, token_hash, user_id, created_at, expires_at, revoked_at
       FROM auth_sessions
       WHERE token_hash = ?
         AND revoked_at IS NULL
         AND expires_at > ?`,
    )
    .bind(tokenHash, now.toISOString())
    .first<SessionRow>();

  return row ?? null;
}

export async function revokeSession(
  db: D1Database,
  token: string,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isSessionTokenValidFormat(token)) {
    return false;
  }

  const tokenHash = await hashSessionToken(token);
  const result = await db
    .prepare(
      `UPDATE auth_sessions
       SET revoked_at = ?
       WHERE token_hash = ? AND revoked_at IS NULL`,
    )
    .bind(now.toISOString(), tokenHash)
    .run();

  return (result.meta.changes ?? 0) > 0;
}

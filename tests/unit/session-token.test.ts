import { describe, expect, it } from "vitest";

import {
  hashSessionToken,
  isSessionTokenValidFormat,
} from "../../worker/services/sessions";

const FIXED_SESSION_TOKEN =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFG";
const FIXED_SESSION_TOKEN_HASH =
  "834b6e67aab8d76ccef4846478052cf0737a3107973ec19c7b7ec9dd1b1cf304";

describe("tokens de sessão", () => {
  it("gera o hash SHA-256 esperado para o vetor fixo", async () => {
    await expect(hashSessionToken(FIXED_SESSION_TOKEN)).resolves.toBe(
      FIXED_SESSION_TOKEN_HASH,
    );
  });

  it("aceita somente tokens opacos base64url de 32 bytes", () => {
    expect(isSessionTokenValidFormat(FIXED_SESSION_TOKEN)).toBe(true);
    expect(isSessionTokenValidFormat("token-com-espaços")).toBe(false);
    expect(isSessionTokenValidFormat("curto")).toBe(false);
  });
});

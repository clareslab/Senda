import { describe, expect, it } from "vitest";

import {
  getLocalDateTime,
  matchesNotificationSlot,
} from "../../shared/lib/notifications";

describe("horário local das notificações", () => {
  it("converte o instante para o fuso de São Paulo", () => {
    const instant = new Date("2026-12-16T02:30:00.000Z");
    const local = getLocalDateTime(instant);

    expect(local.dateIso).toBe("2026-12-15");
    expect(local.minutes).toBe(23 * 60 + 30);
  });

  it("usa o horário de verão quando aplicável", () => {
    const instant = new Date("2026-01-16T02:30:00.000Z");
    const local = getLocalDateTime(instant);

    expect(local.dateIso).toBe("2026-01-15");
    expect(local.hour).toBe(23);
  });
});

describe("janela de envio", () => {
  it("envia no horário configurado", () => {
    expect(matchesNotificationSlot("08:00", 8 * 60)).toBe(true);
    expect(matchesNotificationSlot("20:00", 20 * 60)).toBe(true);
  });

  it("não repete fora da janela", () => {
    expect(matchesNotificationSlot("08:00", 8 * 60 + 5)).toBe(false);
    expect(matchesNotificationSlot("08:00", 7 * 60 + 55)).toBe(false);
  });

  it("envia na primeira janela disponível após o horário", () => {
    expect(matchesNotificationSlot("08:03", 8 * 60)).toBe(false);
    expect(matchesNotificationSlot("08:03", 8 * 60 + 5)).toBe(true);
  });

  it("recusa horário inválido", () => {
    expect(matchesNotificationSlot("24:00", 24 * 60)).toBe(false);
    expect(matchesNotificationSlot("abc", 60)).toBe(false);
  });
});

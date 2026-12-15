import { describe, expect, it } from "vitest";

import {
  getActiveNotificationSlot,
  getLocalDateTime,
  isAllowedNotificationTime,
  matchesNotificationSlot,
  NOTIFICATION_SLOTS,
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

describe("horários disponíveis", () => {
  it("mantém os quatro horários padronizados", () => {
    expect([...NOTIFICATION_SLOTS]).toEqual([
      "08:00",
      "14:00",
      "20:00",
      "22:00",
    ]);
  });

  it("aceita apenas os horários padronizados", () => {
    expect(isAllowedNotificationTime("08:00")).toBe(true);
    expect(isAllowedNotificationTime("14:00")).toBe(true);
    expect(isAllowedNotificationTime("20:00")).toBe(true);
    expect(isAllowedNotificationTime("22:00")).toBe(true);
    expect(isAllowedNotificationTime("07:30")).toBe(false);
    expect(isAllowedNotificationTime("21:30")).toBe(false);
    expect(isAllowedNotificationTime("24:00")).toBe(false);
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

  it("recusa horário inválido", () => {
    expect(matchesNotificationSlot("24:00", 24 * 60)).toBe(false);
    expect(matchesNotificationSlot("abc", 60)).toBe(false);
  });
});

describe("slot ativo da rotina", () => {
  it("ativa o slot no horário configurado", () => {
    expect(getActiveNotificationSlot(8 * 60)).toBe("08:00");
    expect(getActiveNotificationSlot(14 * 60)).toBe("14:00");
    expect(getActiveNotificationSlot(20 * 60)).toBe("20:00");
    expect(getActiveNotificationSlot(22 * 60)).toBe("22:00");
  });

  it("mantém o slot ativo durante a janela de recuperação", () => {
    expect(getActiveNotificationSlot(8 * 60 + 5)).toBe("08:00");
    expect(getActiveNotificationSlot(8 * 60 + 25)).toBe("08:00");
  });

  it("encerra o slot ao fim da janela de recuperação", () => {
    expect(getActiveNotificationSlot(8 * 60 + 30)).toBeNull();
    expect(getActiveNotificationSlot(8 * 60 + 59)).toBeNull();
  });

  it("não ativa slot fora dos horários padronizados", () => {
    expect(getActiveNotificationSlot(7 * 60 + 55)).toBeNull();
    expect(getActiveNotificationSlot(9 * 60)).toBeNull();
    expect(getActiveNotificationSlot(12 * 60)).toBeNull();
    expect(getActiveNotificationSlot(19 * 60 + 59)).toBeNull();
    expect(getActiveNotificationSlot(23 * 60)).toBeNull();
  });
});

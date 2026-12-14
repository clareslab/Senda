import { describe, expect, it } from "vitest";

import {
  parseNotificationSettingsPatch,
  validateMergedSettings,
} from "../../worker/validation/notifications";

describe("preferências de notificação", () => {
  it("aceita atualização parcial válida", () => {
    const result = parseNotificationSettingsPatch({
      primaryEnabled: false,
      secondaryTime: "21:30",
    });

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({
        primaryEnabled: false,
        secondaryTime: "21:30",
      });
    }
  });

  it("recusa corpo vazio", () => {
    const result = parseNotificationSettingsPatch({});

    expect(result.ok).toBe(false);
  });

  it("recusa horário fora do formato HH:MM", () => {
    const invalid = parseNotificationSettingsPatch({ primaryTime: "8:00" });
    const outOfRange = parseNotificationSettingsPatch({
      primaryTime: "24:00",
    });

    expect(invalid.ok).toBe(false);
    expect(outOfRange.ok).toBe(false);
  });

  it("recusa tipos inválidos", () => {
    const result = parseNotificationSettingsPatch({
      primaryEnabled: "sim",
    });

    expect(result.ok).toBe(false);
  });

  it("recusa horários iguais quando ambos estão ativos", () => {
    const result = validateMergedSettings({
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: true,
      secondaryTime: "08:00",
    });

    expect(result.ok).toBe(false);
  });

  it("aceita horários iguais quando a secundária está desativada", () => {
    const result = validateMergedSettings({
      primaryEnabled: true,
      primaryTime: "08:00",
      secondaryEnabled: false,
      secondaryTime: "08:00",
    });

    expect(result.ok).toBe(true);
  });
});

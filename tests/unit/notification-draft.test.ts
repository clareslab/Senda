import { describe, expect, it } from "vitest";

import type { NotificationSettings } from "../../shared/types/notifications";
import { applyNotificationDraft } from "../../src/lib/notificationDraft";

const loadedSettings: NotificationSettings = {
  primaryEnabled: true,
  primaryTime: "08:00",
  secondaryEnabled: true,
  secondaryTime: "20:00",
};

describe("applyNotificationDraft", () => {
  it("cria o rascunho a partir das preferências carregadas quando ainda não existe", () => {
    const draft = applyNotificationDraft(null, loadedSettings, {
      primaryTime: "09:30",
    });

    expect(draft).toEqual({
      primaryEnabled: true,
      primaryTime: "09:30",
      secondaryEnabled: true,
      secondaryTime: "20:00",
    });
  });

  it("altera o horário secundário mesmo sem rascunho anterior", () => {
    const draft = applyNotificationDraft(null, loadedSettings, {
      secondaryTime: "21:45",
    });

    expect(draft?.secondaryTime).toBe("21:45");
    expect(draft?.primaryTime).toBe("08:00");
  });

  it("preserva as alterações já feitas no rascunho", () => {
    const draft = applyNotificationDraft(
      { ...loadedSettings, primaryTime: "09:30" },
      loadedSettings,
      { secondaryTime: "21:45" },
    );

    expect(draft?.primaryTime).toBe("09:30");
    expect(draft?.secondaryTime).toBe("21:45");
  });

  it("altera o estado de ativação dos lembretes", () => {
    const draft = applyNotificationDraft(null, loadedSettings, {
      primaryEnabled: false,
    });

    expect(draft?.primaryEnabled).toBe(false);
    expect(draft?.secondaryEnabled).toBe(true);
  });

  it("mantém o rascunho vazio quando não há preferências carregadas", () => {
    expect(applyNotificationDraft(null, null, { primaryTime: "09:30" })).toBeNull();
  });
});

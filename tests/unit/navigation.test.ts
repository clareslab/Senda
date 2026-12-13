import { describe, expect, it } from "vitest";

import {
  APP_SECTIONS,
  DEFAULT_SECTION,
  getNextSection,
  getSectionLabel,
  getSectionSubtitle,
  isAppSection,
} from "../../src/app/navigation";

describe("navegação principal", () => {
  it("mantém as quatro telas do PRD na ordem definida", () => {
    expect(APP_SECTIONS.map((section) => section.id)).toEqual([
      "today",
      "calendar",
      "progress",
      "profile",
    ]);
    expect(APP_SECTIONS.map((section) => section.label)).toEqual([
      "Hoje",
      "Calendário",
      "Evolução",
      "Perfil",
    ]);
  });

  it("começa na tela Hoje", () => {
    expect(DEFAULT_SECTION).toBe("today");
  });

  it("reconhece seções conhecidas e recusa valores inválidos", () => {
    expect(isAppSection("profile")).toBe(true);
    expect(isAppSection("config")).toBe(false);
  });

  it("devolve rótulo e subtítulo de cada seção", () => {
    expect(getSectionLabel("calendar")).toBe("Calendário");
    expect(getSectionSubtitle("today")).toContain("hoje");
    expect(getSectionSubtitle("profile")).toContain("preferências");
  });

  it("avança entre seções de forma cíclica", () => {
    expect(getNextSection("today")).toBe("calendar");
    expect(getNextSection("profile")).toBe("today");
  });
});

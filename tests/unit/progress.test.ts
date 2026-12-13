import { describe, expect, it } from "vitest";

import {
  calculateProgress,
  formatProgressLabel,
} from "../../src/lib/progress";

describe("calculateProgress", () => {
  it("calcula o percentual de hábitos realizados", () => {
    expect(calculateProgress(2, 4)).toMatchObject({
      completed: 2,
      scheduled: 4,
      percentage: 50,
      isComplete: false,
      isEmpty: false,
    });
  });

  it("considera o dia completo quando todos os hábitos previstos foram realizados", () => {
    expect(calculateProgress(3, 3)).toMatchObject({
      percentage: 100,
      isComplete: true,
      isEmpty: false,
    });
  });

  it("trata dia sem hábitos previstos como vazio e não falho", () => {
    expect(calculateProgress(0, 0)).toMatchObject({
      percentage: 0,
      isComplete: false,
      isEmpty: true,
    });
  });

  it("limita.realizações acima do previsto e valores negativos", () => {
    expect(calculateProgress(5, 2)).toMatchObject({
      completed: 2,
      scheduled: 2,
      percentage: 100,
      isComplete: true,
    });
    expect(calculateProgress(-1, 3)).toMatchObject({
      completed: 0,
      scheduled: 3,
      percentage: 0,
    });
  });
});

describe("formatProgressLabel", () => {
  it("descreve a contagem absoluta do dia", () => {
    expect(formatProgressLabel(calculateProgress(2, 4))).toBe(
      "2 de 4 hábitos realizados",
    );
    expect(formatProgressLabel(calculateProgress(0, 0))).toBe(
      "Nenhum hábito previsto",
    );
  });
});

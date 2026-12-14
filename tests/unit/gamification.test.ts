import { describe, expect, it } from "vitest";

import {
  LEVELS,
  POINT_VALUES,
  calculateStreaks,
  getDayCompletionStatus,
  getLevelForPoints,
  getStreakMilestones,
} from "../../shared/lib/gamification";

function day(date: string, status: "COMPLETE" | "INCOMPLETE" | "NEUTRAL") {
  return { date, status };
}

describe("calculateStreaks", () => {
  it("contabiliza dias completos consecutivos", () => {
    const result = calculateStreaks([
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "COMPLETE"),
      day("2026-01-03", "COMPLETE"),
    ]);

    expect(result).toEqual({ current: 3, best: 3 });
  });

  it("interrompe a sequência em dia incompleto", () => {
    const result = calculateStreaks([
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "INCOMPLETE"),
      day("2026-01-03", "COMPLETE"),
    ]);

    expect(result).toEqual({ current: 1, best: 1 });
  });

  it("não interrompe a sequência em dia sem hábitos previstos", () => {
    const result = calculateStreaks([
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "NEUTRAL"),
      day("2026-01-03", "COMPLETE"),
    ]);

    expect(result).toEqual({ current: 2, best: 2 });
  });

  it("mantém o recorde quando a sequência atual zera", () => {
    const result = calculateStreaks([
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "COMPLETE"),
      day("2026-01-03", "COMPLETE"),
      day("2026-01-04", "COMPLETE"),
      day("2026-01-05", "INCOMPLETE"),
    ]);

    expect(result).toEqual({ current: 0, best: 4 });
  });

  it("considera a sequência atual mesmo com o dia de hoje pendente", () => {
    const result = calculateStreaks([
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "COMPLETE"),
      day("2026-01-03", "INCOMPLETE"),
      day("2026-01-04", "NEUTRAL"),
    ]);

    expect(result).toEqual({ current: 0, best: 2 });
  });

  it("ordena os dias recebidos antes de calcular", () => {
    const result = calculateStreaks([
      day("2026-01-03", "COMPLETE"),
      day("2026-01-01", "COMPLETE"),
      day("2026-01-02", "COMPLETE"),
    ]);

    expect(result).toEqual({ current: 3, best: 3 });
  });
});

describe("getLevelForPoints", () => {
  it("devolve o nível inicial sem pontos", () => {
    expect(getLevelForPoints(0)).toEqual({
      level: 1,
      name: "Iniciante",
      currentLevelPoints: 0,
      nextLevelPoints: 300,
      pointsToNextLevel: 300,
    });
  });

  it("promove para o nível seguinte ao atingir a pontuação", () => {
    expect(getLevelForPoints(300)).toMatchObject({
      level: 2,
      name: "Consistente",
      nextLevelPoints: 800,
      pointsToNextLevel: 500,
    });
  });

  it("avança níveis intermediários", () => {
    expect(getLevelForPoints(1500)).toMatchObject({
      level: 4,
      name: "Determinado",
    });
  });

  it("trata o nível máximo sem próxima meta", () => {
    expect(getLevelForPoints(5000)).toEqual({
      level: 6,
      name: "Mestre dos Hábitos",
      currentLevelPoints: 5000,
      nextLevelPoints: null,
      pointsToNextLevel: null,
    });
  });

  it("normaliza pontos negativos", () => {
    expect(getLevelForPoints(-50).name).toBe("Iniciante");
  });

  it("usa os limiares do PRD", () => {
    expect(LEVELS.map((level) => level.points)).toEqual([
      0, 300, 800, 1500, 3000, 5000,
    ]);
  });
});

describe("getStreakMilestones", () => {
  it("marca a semana completa aos sete dias", () => {
    expect(getStreakMilestones(7)).toEqual({
      sevenDay: true,
      thirtyDay: false,
    });
  });

  it("marca os trinta dias", () => {
    expect(getStreakMilestones(30)).toEqual({
      sevenDay: false,
      thirtyDay: true,
    });
  });

  it("não marca dias intermediários", () => {
    expect(getStreakMilestones(8)).toEqual({
      sevenDay: false,
      thirtyDay: false,
    });
  });
});

describe("getDayCompletionStatus", () => {
  it("trata dia sem hábitos como neutro", () => {
    expect(getDayCompletionStatus(0, 0)).toBe("NEUTRAL");
  });

  it("trata dia totalmente realizado como completo", () => {
    expect(getDayCompletionStatus(3, 3)).toBe("COMPLETE");
  });

  it("trata dia parcial como incompleto", () => {
    expect(getDayCompletionStatus(3, 2)).toBe("INCOMPLETE");
  });
});

describe("valores de pontos", () => {
  it("segue a pontuação do PRD", () => {
    expect(POINT_VALUES).toEqual({
      HABIT_DONE: 10,
      DAY_COMPLETE: 20,
      STREAK_7: 50,
      STREAK_30: 200,
    });
  });
});

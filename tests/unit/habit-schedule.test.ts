import { describe, expect, it } from "vitest";

import {
  getHabitStateForDate,
  isHabitActiveOnDate,
  isHabitScheduledOnDate,
} from "../../shared/lib/habits";

const daily = {
  frequencyType: "DAILY" as const,
  weekdays: [],
  weeklyTarget: null,
  startDate: "2026-12-14",
  endDate: null,
  active: true,
};

const weekdays = {
  ...daily,
  frequencyType: "WEEKDAYS" as const,
  weekdays: [1, 3, 5],
};

const weeklyTarget = {
  ...daily,
  frequencyType: "WEEKLY_TARGET" as const,
  weeklyTarget: 3,
};

describe("vigência do hábito", () => {
  it("não considera datas antes do início ou depois do fim", () => {
    expect(isHabitActiveOnDate(daily, "2026-12-13")).toBe(false);
    expect(isHabitActiveOnDate(daily, "2026-12-14")).toBe(true);
    expect(
      isHabitActiveOnDate({ ...daily, endDate: "2026-12-20" }, "2026-12-21"),
    ).toBe(false);
  });
});

describe("agendamento por frequência", () => {
  it("DAILY vale todos os dias dentro da vigência", () => {
    expect(isHabitScheduledOnDate(daily, "2026-12-16")).toBe(true);
    expect(isHabitScheduledOnDate(daily, "2026-12-13")).toBe(false);
  });

  it("WEEKDAYS vale somente nos dias escolhidos", () => {
    expect(isHabitScheduledOnDate(weekdays, "2026-12-14")).toBe(true);
    expect(isHabitScheduledOnDate(weekdays, "2026-12-15")).toBe(false);
    expect(isHabitScheduledOnDate(weekdays, "2026-12-16")).toBe(true);
  });

  it("WEEKLY_TARGET vale enquanto a meta da semana não foi atingida", () => {
    expect(isHabitScheduledOnDate(weeklyTarget, "2026-12-14", 0)).toBe(true);
    expect(isHabitScheduledOnDate(weeklyTarget, "2026-12-14", 2)).toBe(true);
    expect(isHabitScheduledOnDate(weeklyTarget, "2026-12-14", 3)).toBe(false);
    expect(isHabitScheduledOnDate(weeklyTarget, "2026-12-14", 4)).toBe(false);
  });

  it("expõe o estado diário derivado", () => {
    expect(getHabitStateForDate(daily, "2026-12-14")).toBe("PENDING");
    expect(getHabitStateForDate(daily, "2026-12-13")).toBe("NOT_APPLICABLE");
    expect(getHabitStateForDate(weeklyTarget, "2026-12-14", 3)).toBe(
      "NOT_APPLICABLE",
    );
  });
});

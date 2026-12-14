import { describe, expect, it } from "vitest";

import {
  deriveHabitState,
  getWeekCompletionCount,
  isEditableLogDate,
  isHabitScheduledOnDateWithCompletions,
} from "../../shared/lib/logs";

const TODAY = "2026-12-16";

const daily = {
  id: 1,
  frequencyType: "DAILY" as const,
  weekdays: [],
  weeklyTarget: null,
  startDate: "2026-12-01",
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
  weeklyTarget: 2,
};

describe("janela de edição retroativa", () => {
  it("permite hoje e os seis dias anteriores", () => {
    expect(isEditableLogDate("2026-12-16", TODAY)).toBe(true);
    expect(isEditableLogDate("2026-12-10", TODAY)).toBe(true);
    expect(isEditableLogDate("2026-12-09", TODAY)).toBe(false);
  });

  it("recusa datas futuras", () => {
    expect(isEditableLogDate("2026-12-17", TODAY)).toBe(false);
  });
});

describe("aplicabilidade do hábito", () => {
  it("mantém a vigência do início e do fim", () => {
    expect(isHabitScheduledOnDateWithCompletions(daily, "2025-12-31", 0)).toBe(
      false,
    );
    expect(
      isHabitScheduledOnDateWithCompletions(
        { ...daily, endDate: "2026-12-10" },
        "2026-12-11",
        0,
      ),
    ).toBe(false);
  });

  it("WEEKDAYS respeita os dias escolhidos", () => {
    expect(isHabitScheduledOnDateWithCompletions(weekdays, "2026-12-16", 0)).toBe(
      true,
    );
    expect(isHabitScheduledOnDateWithCompletions(weekdays, "2026-12-17", 0)).toBe(
      false,
    );
  });

  it("WEEKLY_TARGET deixa de ser previsto quando a meta é atingida", () => {
    expect(isHabitScheduledOnDateWithCompletions(weeklyTarget, "2026-12-16", 1)).toBe(
      true,
    );
    expect(isHabitScheduledOnDateWithCompletions(weeklyTarget, "2026-12-16", 2)).toBe(
      false,
    );
  });
});

describe("contagem semanal de realizações", () => {
  const logs = [
    { habitId: 1, logDate: "2026-12-14", status: "DONE" as const },
    { habitId: 1, logDate: "2026-12-16", status: "DONE" as const },
    { habitId: 1, logDate: "2026-12-17", status: "DONE" as const },
    { habitId: 2, logDate: "2026-12-15", status: "DONE" as const },
    { habitId: 1, logDate: "2026-12-15", status: "NOT_DONE" as const },
  ];

  it("conta apenas realizações do mesmo hábito dentro da semana e até a data", () => {
    expect(getWeekCompletionCount(logs, 1, "2026-12-16")).toBe(2);
    expect(getWeekCompletionCount(logs, 1, "2026-12-14")).toBe(1);
    expect(getWeekCompletionCount(logs, 2, "2026-12-16")).toBe(1);
  });

  it("reinicia a contagem na segunda-feira", () => {
    expect(getWeekCompletionCount(logs, 1, "2026-12-21")).toBe(0);
  });
});

describe("estado diário derivado", () => {
  it("usa o registro quando existe", () => {
    expect(
      deriveHabitState(
        daily,
        "2026-12-16",
        { habitId: 1, logDate: "2026-12-16", status: "DONE" },
        0,
        TODAY,
      ),
    ).toBe("DONE");

    expect(
      deriveHabitState(
        daily,
        "2026-12-16",
        { habitId: 1, logDate: "2026-12-16", status: "NOT_DONE" },
        0,
        TODAY,
      ),
    ).toBe("NOT_DONE");
  });

  it("marca dias passados sem registro como encerrados sem registro", () => {
    expect(deriveHabitState(daily, "2026-12-15", null, 0, TODAY)).toBe(
      "UNRECORDED_CLOSED",
    );
  });

  it("mantém pendente o dia atual e os futuros", () => {
    expect(deriveHabitState(daily, "2026-12-16", null, 0, TODAY)).toBe(
      "PENDING",
    );
    expect(deriveHabitState(daily, "2026-12-17", null, 0, TODAY)).toBe(
      "PENDING",
    );
  });

  it("não previsto quando o hábito não se aplica na data", () => {
    expect(deriveHabitState(weekdays, "2026-12-17", null, 0, TODAY)).toBe(
      "NOT_APPLICABLE",
    );
    expect(
      deriveHabitState(weeklyTarget, "2026-12-16", null, 2, TODAY),
    ).toBe("NOT_APPLICABLE");
  });
});

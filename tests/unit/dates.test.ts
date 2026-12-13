import { describe, expect, it } from "vitest";

import {
  addDays,
  APP_TIME_ZONE,
  buildDayOption,
  buildWeekStrip,
  diffDays,
  findDayOption,
  formatDayNumber,
  formatLongDate,
  formatMonthShort,
  formatWeekdayLong,
  formatWeekdayShort,
  getTodayIso,
  getWeekdayIndex,
} from "../../src/lib/dates";

describe("getTodayIso", () => {
  it("usa a data local de São Paulo", () => {
    const instant = new Date("2026-12-13T02:30:00.000Z");

    expect(getTodayIso(instant)).toBe("2026-12-12");
    expect(getTodayIso(instant, APP_TIME_ZONE)).toBe("2026-12-12");
  });

  it("avança o dia quando o horário local já virou o dia seguinte", () => {
    const instant = new Date("2026-12-13T23:30:00.000Z");

    expect(getTodayIso(instant)).toBe("2026-12-13");
  });
});

describe("addDays", () => {
  it("soma e subtrai dias atravessando meses e ano", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("mantém o mesmo dia ao somar zero", () => {
    expect(addDays("2026-12-13", 0)).toBe("2026-12-13");
  });
});

describe("diffDays", () => {
  it("calcula a diferença em dias", () => {
    expect(diffDays("2026-12-13", "2026-12-16")).toBe(3);
    expect(diffDays("2026-12-16", "2026-12-13")).toBe(-3);
    expect(diffDays("2026-12-13", "2026-12-13")).toBe(0);
  });
});

describe("getWeekdayIndex", () => {
  it("usa domingo como zero e segunda-feira como um", () => {
    expect(getWeekdayIndex("2026-12-13")).toBe(0);
    expect(getWeekdayIndex("2026-12-14")).toBe(1);
  });
});

describe("formatadores", () => {
  it("formata dia da semana, número e mês", () => {
    expect(formatWeekdayShort("2026-12-13")).toBe("dom");
    expect(formatWeekdayLong("2026-12-13")).toBe("domingo");
    expect(formatDayNumber("2026-12-13")).toBe("13");
    expect(formatMonthShort("2026-12-13")).toBe("dez");
    expect(formatLongDate("2026-12-13")).toBe("13 de dezembro");
  });
});

describe("buildDayOption", () => {
  it("classifica o dia em relação a hoje", () => {
    const today = "2026-12-13";

    expect(buildDayOption("2026-12-13", today)).toMatchObject({
      isToday: true,
      isFuture: false,
      isPast: false,
    });
    expect(buildDayOption("2026-12-14", today)).toMatchObject({
      isToday: false,
      isFuture: true,
      isPast: false,
    });
    expect(buildDayOption("2026-12-12", today)).toMatchObject({
      isToday: false,
      isFuture: false,
      isPast: true,
    });
  });
});

describe("buildWeekStrip", () => {
  it("monta três dias anteriores, hoje e três posteriores", () => {
    const strip = buildWeekStrip("2026-12-13");

    expect(strip).toHaveLength(7);
    expect(strip.map((day) => day.iso)).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
    expect(strip.filter((day) => day.isToday)).toHaveLength(1);
    expect(strip[3]?.iso).toBe("2026-12-13");
  });

  it("permite localizar um dia da faixa", () => {
    const strip = buildWeekStrip("2026-12-13");

    expect(findDayOption(strip, "2026-12-15")?.dayNumber).toBe("15");
    expect(findDayOption(strip, "2026-12-20")).toBeNull();
  });
});

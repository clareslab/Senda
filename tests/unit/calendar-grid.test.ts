import { describe, expect, it } from "vitest";

import {
  addMonths,
  buildMonthMatrix,
  getMonthEndIso,
  getMonthStartIso,
  getWeekStartIso,
} from "../../shared/lib/dates";

describe("mês de calendário", () => {
  it("calcula o primeiro e o último dia do mês", () => {
    expect(getMonthStartIso("2026-12-16")).toBe("2026-12-01");
    expect(getMonthEndIso("2026-12-16")).toBe("2026-12-31");
    expect(getMonthEndIso("2026-02-10")).toBe("2026-02-28");
    expect(getMonthEndIso("2024-02-10")).toBe("2024-02-29");
  });

  it("navega entre meses preservando o dia quando possível", () => {
    expect(addMonths("2026-12-16", 1)).toBe("2027-01-16");
    expect(addMonths("2026-12-16", -1)).toBe("2026-11-16");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
  });

  it("começa a semana na segunda-feira", () => {
    expect(getWeekStartIso("2026-12-16")).toBe("2026-12-14");
    expect(getWeekStartIso("2026-12-14")).toBe("2026-12-14");
    expect(getWeekStartIso("2026-12-20")).toBe("2026-12-14");
  });

  it("monta a matriz do mês com células do mês atual", () => {
    const weeks = buildMonthMatrix("2026-12-16");
    const cells = weeks.flat();

    expect(weeks.length).toBeGreaterThanOrEqual(5);
    expect(cells.filter((cell) => cell.isCurrentMonth)).toHaveLength(31);
    expect(weeks[0][0].date).toBeNull();
    expect(weeks[0][0].dayNumber).toBeNull();
    expect(
      cells.some((cell) => cell.date === "2026-12-01" && cell.isCurrentMonth),
    ).toBe(true);
    expect(
      cells.some((cell) => cell.date === "2026-12-31" && cell.isCurrentMonth),
    ).toBe(true);
  });
});

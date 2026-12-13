import { describe, expect, it } from "vitest";

import type { HabitSummary } from "../../shared/types/habits";
import {
  countCompleted,
  countPending,
  countScheduled,
  describeHabitState,
} from "../../src/lib/habitStates";

const habits: HabitSummary[] = [
  { id: 1, name: "Caminhar", icon: null, state: "DONE" },
  { id: 2, name: "Ler", icon: null, state: "PENDING" },
  { id: 3, name: "Beber água", icon: null, state: "NOT_DONE" },
  { id: 4, name: "Meditar", icon: null, state: "NOT_APPLICABLE" },
];

describe("describeHabitState", () => {
  it("descreve cada estado diário do PRD", () => {
    expect(describeHabitState("DONE")).toEqual({
      label: "Realizado",
      tone: "success",
    });
    expect(describeHabitState("NOT_DONE")).toEqual({
      label: "Não realizado",
      tone: "danger",
    });
    expect(describeHabitState("PENDING")).toEqual({
      label: "Pendente",
      tone: "warning",
    });
    expect(describeHabitState("UNRECORDED_CLOSED")).toEqual({
      label: "Sem registro",
      tone: "neutral",
    });
    expect(describeHabitState("NOT_APPLICABLE")).toEqual({
      label: "Não previsto",
      tone: "neutral",
    });
  });
});

describe("contagens do dia", () => {
  it("conta previstos, realizados e pendentes", () => {
    expect(countScheduled(habits)).toBe(3);
    expect(countCompleted(habits)).toBe(1);
    expect(countPending(habits)).toBe(1);
  });

  it("trata dia sem hábitos como zerado", () => {
    expect(countScheduled([])).toBe(0);
    expect(countCompleted([])).toBe(0);
    expect(countPending([])).toBe(0);
  });
});

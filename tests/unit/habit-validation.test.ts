import { describe, expect, it } from "vitest";

import {
  parseCreateHabitInput,
  parseUpdateHabitInput,
} from "../../worker/validation/habits";

const TODAY = "2026-12-14";

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Caminhar",
    categoryId: 1,
    frequencyType: "DAILY",
    ...overrides,
  };
}

describe("validação de criação de hábito", () => {
  it("aceita um hábito diário válido", () => {
    const result = parseCreateHabitInput(createBody(), TODAY);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({
        name: "Caminhar",
        description: null,
        icon: null,
        categoryId: 1,
        frequencyType: "DAILY",
        weekdays: [],
        weeklyTarget: null,
        startDate: TODAY,
      });
    }
  });

  it("exige nome, categoria e frequência", () => {
    const result = parseCreateHabitInput({}, TODAY);

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors).toContain("name é obrigatório.");
      expect(result.errors).toContain("categoryId é obrigatório.");
      expect(result.errors).toContain("frequencyType é obrigatório.");
    }
  });

  it("exige dias da semana para WEEKDAYS", () => {
    const result = parseCreateHabitInput(
      createBody({ frequencyType: "WEEKDAYS" }),
      TODAY,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors).toContain("Escolha ao menos um dia da semana.");
    }
  });

  it("normaliza e ordena os dias da semana", () => {
    const result = parseCreateHabitInput(
      createBody({ frequencyType: "WEEKDAYS", weekdays: [5, 1, 1] }),
      TODAY,
    );

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value.weekdays).toEqual([1, 5]);
    }
  });

  it("recusa dias da semana fora de 1 a 7", () => {
    const result = parseCreateHabitInput(
      createBody({ frequencyType: "WEEKDAYS", weekdays: [0, 8] }),
      TODAY,
    );

    expect(result.ok).toBe(false);
  });

  it("exige meta semanal entre 1 e 7 para WEEKLY_TARGET", () => {
    const missing = parseCreateHabitInput(
      createBody({ frequencyType: "WEEKLY_TARGET" }),
      TODAY,
    );
    const invalid = parseCreateHabitInput(
      createBody({ frequencyType: "WEEKLY_TARGET", weeklyTarget: 9 }),
      TODAY,
    );

    expect(missing.ok).toBe(false);
    expect(invalid.ok).toBe(false);
  });

  it("recusa weekdays ou weeklyTarget sem a frequência correspondente", () => {
    const withWeekdays = parseCreateHabitInput(
      createBody({ frequencyType: "DAILY", weekdays: [1] }),
      TODAY,
    );
    const withTarget = parseCreateHabitInput(
      createBody({ frequencyType: "DAILY", weeklyTarget: 2 }),
      TODAY,
    );

    expect(withWeekdays.ok).toBe(false);
    expect(withTarget.ok).toBe(false);
  });

  it("recusa nome longo demais e corpo inválido", () => {
    const longName = parseCreateHabitInput(
      createBody({ name: "a".repeat(81) }),
      TODAY,
    );
    const invalidBody = parseCreateHabitInput("texto", TODAY);

    expect(longName.ok).toBe(false);
    expect(invalidBody.ok).toBe(false);
  });

  it("recusa data inicial distante e anterior à janela de edição", () => {
    const tooFar = parseCreateHabitInput(
      createBody({ startDate: "2028-01-01" }),
      TODAY,
    );
    const tooOld = parseCreateHabitInput(
      createBody({ startDate: "2026-12-07" }),
      TODAY,
    );
    const allowed = parseCreateHabitInput(
      createBody({ startDate: "2026-12-08" }),
      TODAY,
    );

    expect(tooFar.ok).toBe(false);
    expect(tooOld.ok).toBe(false);
    expect(allowed.ok).toBe(true);
  });
});

describe("validação de atualização de hábito", () => {
  it("aceita alteração de campos simples", () => {
    const result = parseUpdateHabitInput({ name: "Correr" }, TODAY);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({ name: "Correr" });
    }
  });

  it("aceita troca de frequência com dias e data de vigência", () => {
    const result = parseUpdateHabitInput(
      {
        frequencyType: "WEEKDAYS",
        weekdays: [1, 3],
        effectiveFrom: "2026-12-15",
      },
      TODAY,
    );

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value.frequencyType).toBe("WEEKDAYS");
      expect(result.value.weekdays).toEqual([1, 3]);
      expect(result.value.weeklyTarget).toBeNull();
      expect(result.value.effectiveFrom).toBe("2026-12-15");
    }
  });

  it("recusa dias da semana sem informar a frequência", () => {
    const result = parseUpdateHabitInput({ weekdays: [2] }, TODAY);

    expect(result.ok).toBe(false);
  });

  it("recusa data de vigência no passado", () => {
    const result = parseUpdateHabitInput(
      { frequencyType: "DAILY", effectiveFrom: "2026-12-01" },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });
});

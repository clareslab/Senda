import { describe, expect, it } from "vitest";

import { calculateGoalProgress } from "../../shared/types/goals";
import {
  parseGoalPatch,
  parseGoalPayload,
  validateMergedGoal,
} from "../../worker/validation/goals";

const TODAY = "2026-12-14";

describe("parseGoalPayload", () => {
  it("aceita meta individual com hábito", () => {
    const result = parseGoalPayload(
      {
        title: "Caminhar três vezes",
        goalType: "HABIT",
        habitId: 12,
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({
        title: "Caminhar três vezes",
        goalType: "HABIT",
        habitId: 12,
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      });
    }
  });

  it("aceita meta semanal sem hábito", () => {
    const result = parseGoalPayload(
      {
        title: "Completar cinco dias",
        goalType: "WEEKLY",
        habitId: null,
        targetValue: 5,
        metric: "COMPLETE_DAYS",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(true);
  });

  it("recusa meta individual sem hábito", () => {
    const result = parseGoalPayload(
      {
        title: "Caminhar",
        goalType: "HABIT",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("habitId é obrigatório");
    }
  });

  it("recusa título vazio", () => {
    const result = parseGoalPayload(
      {
        title: "   ",
        goalType: "WEEKLY",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });

  it("recusa tipo e métrica desconhecidos", () => {
    const result = parseGoalPayload(
      {
        title: "Meta",
        goalType: "YEARLY",
        targetValue: 3,
        metric: "DURATION",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("goalType deve ser");
      expect(result.errors.join(" ")).toContain("metric deve ser");
    }
  });

  it("recusa percentual acima de 100", () => {
    const result = parseGoalPayload(
      {
        title: "Consistência",
        goalType: "MONTHLY",
        targetValue: 120,
        metric: "PERCENTAGE",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });

  it("recusa período semanal maior que sete dias", () => {
    const result = parseGoalPayload(
      {
        title: "Semana",
        goalType: "WEEKLY",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("7 dias");
    }
  });

  it("recusa período no passado", () => {
    const result = parseGoalPayload(
      {
        title: "Passada",
        goalType: "WEEKLY",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-07",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("passado");
    }
  });

  it("recusa datas inválidas", () => {
    const result = parseGoalPayload(
      {
        title: "Meta",
        goalType: "WEEKLY",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "14/12/2026",
        periodEnd: "2026-12-20",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });

  it("recusa período invertido", () => {
    const result = parseGoalPayload(
      {
        title: "Meta",
        goalType: "WEEKLY",
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: "2026-12-20",
        periodEnd: "2026-12-14",
      },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });
});

describe("parseGoalPatch", () => {
  it("aceita atualização parcial", () => {
    const result = parseGoalPatch({ targetValue: 5 });

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({ targetValue: 5 });
    }
  });

  it("recusa alteração do tipo", () => {
    const result = parseGoalPatch({ goalType: "MONTHLY" });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.errors.join(" ")).toContain("goalType não pode ser alterado");
    }
  });

  it("recusa alvo não positivo", () => {
    const result = parseGoalPatch({ targetValue: 0 });

    expect(result.ok).toBe(false);
  });
});

describe("validateMergedGoal", () => {
  const current = {
    title: "Meta original",
    goalType: "HABIT" as const,
    habitId: 4,
    targetValue: 3,
    metric: "COMPLETIONS" as const,
    periodStart: "2026-12-14",
    periodEnd: "2026-12-20",
  };

  it("mantém os campos não enviados", () => {
    const result = validateMergedGoal(current, { targetValue: 5 }, TODAY);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.value).toEqual({ ...current, targetValue: 5 });
    }
  });

  it("recusa remover o hábito de meta individual", () => {
    const result = validateMergedGoal(current, { habitId: null }, TODAY);

    expect(result.ok).toBe(false);
  });

  it("recusa percentual inconsistente com o alvo", () => {
    const result = validateMergedGoal(
      current,
      { metric: "PERCENTAGE", targetValue: 120 },
      TODAY,
    );

    expect(result.ok).toBe(false);
  });

  it("permite editar meta com período já encerrado", () => {
    const result = validateMergedGoal(
      { ...current, periodStart: "2026-12-01", periodEnd: "2026-12-07" },
      { title: "Novo título" },
      TODAY,
    );

    expect(result.ok).toBe(true);
  });
});

describe("calculateGoalProgress", () => {
  it("calcula percentual de realizações", () => {
    const result = calculateGoalProgress({
      targetValue: 4,
      metric: "COMPLETIONS",
      achieved: 2,
      periodEnd: "2026-12-20",
      todayIso: TODAY,
      active: true,
    });

    expect(result).toEqual({
      progress: 2,
      percentage: 50,
      status: "IN_PROGRESS",
    });
  });

  it("marca meta concluída ao atingir o objetivo", () => {
    const result = calculateGoalProgress({
      targetValue: 3,
      metric: "COMPLETIONS",
      achieved: 3,
      periodEnd: "2026-12-20",
      todayIso: TODAY,
      active: true,
    });

    expect(result.status).toBe("COMPLETED");
    expect(result.percentage).toBe(100);
  });

  it("marca meta não atingida quando o período termina", () => {
    const result = calculateGoalProgress({
      targetValue: 3,
      metric: "COMPLETIONS",
      achieved: 1,
      periodEnd: "2026-12-13",
      todayIso: TODAY,
      active: true,
    });

    expect(result.status).toBe("NOT_ACHIEVED");
  });

  it("mantém meta concluída mesmo depois do período", () => {
    const result = calculateGoalProgress({
      targetValue: 3,
      metric: "COMPLETIONS",
      achieved: 3,
      periodEnd: "2026-12-13",
      todayIso: TODAY,
      active: true,
    });

    expect(result.status).toBe("COMPLETED");
  });

  it("trata meta encerrada semalterar o progresso", () => {
    const result = calculateGoalProgress({
      targetValue: 3,
      metric: "COMPLETIONS",
      achieved: 1,
      periodEnd: "2026-12-20",
      todayIso: TODAY,
      active: false,
    });

    expect(result.status).toBe("CLOSED");
    expect(result.progress).toBe(1);
  });

  it("usa o percentual direto na métrica de consistência", () => {
    const result = calculateGoalProgress({
      targetValue: 80,
      metric: "PERCENTAGE",
      achieved: 65,
      periodEnd: "2026-12-31",
      todayIso: TODAY,
      active: true,
    });

    expect(result.percentage).toBe(65);
    expect(result.status).toBe("IN_PROGRESS");
  });

  it("considera concluída meta de consistência atingida", () => {
    const result = calculateGoalProgress({
      targetValue: 80,
      metric: "PERCENTAGE",
      achieved: 85,
      periodEnd: "2026-12-31",
      todayIso: TODAY,
      active: true,
    });

    expect(result.status).toBe("COMPLETED");
  });
});

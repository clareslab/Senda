import { useCallback, useEffect, useState } from "react";

import type { Goal, GoalPatch, GoalPayload } from "../../shared/types/goals";
import {
  ApiRequestError,
  archiveGoal as requestArchiveGoal,
  createGoal as requestCreateGoal,
  fetchGoals,
  updateGoal as requestUpdateGoal,
} from "../services/api";

export type GoalsStatus = "loading" | "ready" | "error";

export interface GoalsState {
  status: GoalsStatus;
  goals: Goal[];
  errorMessage: string | null;
  isSaving: boolean;
}

export interface GoalsActions {
  create: (payload: GoalPayload) => Promise<boolean>;
  update: (goalId: number, patch: GoalPatch) => Promise<boolean>;
  archive: (goalId: number) => Promise<boolean>;
  reload: () => Promise<void>;
}

const INITIAL_STATE: GoalsState = {
  status: "loading",
  goals: [],
  errorMessage: null,
  isSaving: false,
};

export function useGoals(
  sessionToken: string | null,
): GoalsState & GoalsActions {
  const [state, setState] = useState<GoalsState>(INITIAL_STATE);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      try {
        const goals = await fetchGoals(sessionToken, signal);
        setState((current) => ({
          ...current,
          status: "ready",
          goals,
          errorMessage: null,
        }));
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setState((current) => ({
          ...current,
          status: "error",
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível carregar as metas.",
        }));
      }
    },
    [sessionToken],
  );

  useEffect(() => {
    const controller = new AbortController();

    void load(controller.signal);

    return () => controller.abort();
  }, [load]);

  const create = useCallback(
    async (payload: GoalPayload): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const goal = await requestCreateGoal(sessionToken, payload);
        setState((current) => ({
          ...current,
          status: "ready",
          goals: [goal, ...current.goals],
          errorMessage: null,
          isSaving: false,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível criar a meta.",
          isSaving: false,
        }));
        return false;
      }
    },
    [sessionToken],
  );

  const update = useCallback(
    async (goalId: number, patch: GoalPatch): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const goal = await requestUpdateGoal(sessionToken, goalId, patch);
        setState((current) => ({
          ...current,
          goals: current.goals.map((item) =>
            item.id === goalId ? goal : item,
          ),
          errorMessage: null,
          isSaving: false,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível atualizar a meta.",
          isSaving: false,
        }));
        return false;
      }
    },
    [sessionToken],
  );

  const archive = useCallback(
    async (goalId: number): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const goal = await requestArchiveGoal(sessionToken, goalId);
        setState((current) => ({
          ...current,
          goals: current.goals.map((item) =>
            item.id === goalId ? goal : item,
          ),
          errorMessage: null,
          isSaving: false,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível encerrar a meta.",
          isSaving: false,
        }));
        return false;
      }
    },
    [sessionToken],
  );

  const reload = useCallback(async () => {
    await load();
  }, [load]);

  return { ...state, create, update, archive, reload };
}

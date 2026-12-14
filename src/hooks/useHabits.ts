import { useCallback, useEffect, useState } from "react";

import type {
  Category,
  CreateHabitPayload,
  Habit,
  HabitLibraryItem,
  UpdateHabitPayload,
} from "../../shared/types/habits";
import {
  ApiRequestError,
  archiveHabit as requestArchiveHabit,
  createHabit as requestCreateHabit,
  fetchCategories,
  fetchHabitLibrary,
  fetchHabits,
  updateHabit as requestUpdateHabit,
} from "../services/api";

export type HabitsStatus = "loading" | "ready" | "error";

export interface HabitsState {
  status: HabitsStatus;
  habits: Habit[];
  categories: Category[];
  library: HabitLibraryItem[];
  errorMessage: string | null;
  isSaving: boolean;
}

export interface HabitsActions {
  create: (payload: CreateHabitPayload) => Promise<boolean>;
  update: (habitId: number, payload: UpdateHabitPayload) => Promise<boolean>;
  archive: (habitId: number) => Promise<boolean>;
  reload: () => Promise<void>;
}

const INITIAL_STATE: HabitsState = {
  status: "loading",
  habits: [],
  categories: [],
  library: [],
  errorMessage: null,
  isSaving: false,
};

export type HabitsContext = HabitsState & HabitsActions;

export function useHabits(sessionToken: string | null): HabitsContext {
  const [state, setState] = useState<HabitsState>(INITIAL_STATE);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!sessionToken) {
      return;
    }

    setState((current) => ({ ...current, status: "loading" }));

    try {
      const [habits, categories, library] = await Promise.all([
        fetchHabits(sessionToken, false, signal),
        fetchCategories(sessionToken, signal),
        fetchHabitLibrary(sessionToken, signal),
      ]);

      setState({
        status: "ready",
        habits,
        categories,
        library,
        errorMessage: null,
        isSaving: false,
      });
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
            : "Não foi possível carregar seus hábitos.",
        isSaving: false,
      }));
    }
  }, [sessionToken]);

  useEffect(() => {
    const controller = new AbortController();

    void load(controller.signal);

    return () => controller.abort();
  }, [load]);

  const create = useCallback(
    async (payload: CreateHabitPayload): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const habit = await requestCreateHabit(sessionToken, payload);
        setState((current) => ({
          ...current,
          habits: [...current.habits, habit].sort((first, second) =>
            first.name.localeCompare(second.name, "pt-BR"),
          ),
          isSaving: false,
          errorMessage: null,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          isSaving: false,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível salvar o hábito.",
        }));
        return false;
      }
    },
    [sessionToken],
  );

  const update = useCallback(
    async (habitId: number, payload: UpdateHabitPayload): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const habit = await requestUpdateHabit(sessionToken, habitId, payload);
        setState((current) => ({
          ...current,
          habits: current.habits
            .map((item) => (item.id === habit.id ? habit : item))
            .sort((first, second) =>
              first.name.localeCompare(second.name, "pt-BR"),
            ),
          isSaving: false,
          errorMessage: null,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          isSaving: false,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível atualizar o hábito.",
        }));
        return false;
      }
    },
    [sessionToken],
  );

  const archive = useCallback(
    async (habitId: number): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        await requestArchiveHabit(sessionToken, habitId);
        setState((current) => ({
          ...current,
          habits: current.habits.filter((habit) => habit.id !== habitId),
          isSaving: false,
          errorMessage: null,
        }));
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          isSaving: false,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível arquivar o hábito.",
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

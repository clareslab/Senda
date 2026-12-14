import { useCallback, useEffect, useState } from "react";

import type { DailySummary, LogStatus } from "../../shared/types/habits";
import {
  ApiRequestError,
  deleteHabitLog,
  fetchDailySummary,
  putHabitLog,
} from "../services/api";

export type DailySummaryStatus = "loading" | "ready" | "error";

export interface DailySummaryState {
  status: DailySummaryStatus;
  summary: DailySummary | null;
  errorMessage: string | null;
  pendingHabitId: number | null;
}

export interface DailySummaryActions {
  mark: (habitId: number, status: LogStatus) => Promise<boolean>;
  clear: (habitId: number) => Promise<boolean>;
  reload: () => Promise<void>;
}

export function useDailySummary(
  sessionToken: string | null,
  dateIso: string,
): DailySummaryState & DailySummaryActions {
  const [state, setState] = useState<DailySummaryState>({
    status: "loading",
    summary: null,
    errorMessage: null,
    pendingHabitId: null,
  });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      setState((current) => ({ ...current, status: "loading" }));

      try {
        const summary = await fetchDailySummary(sessionToken, dateIso, signal);
        setState({
          status: "ready",
          summary,
          errorMessage: null,
          pendingHabitId: null,
        });
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setState({
          status: "error",
          summary: null,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível carregar o dia.",
          pendingHabitId: null,
        });
      }
    },
    [dateIso, sessionToken],
  );

  useEffect(() => {
    const controller = new AbortController();

    void load(controller.signal);

    return () => controller.abort();
  }, [load]);

  const mark = useCallback(
    async (habitId: number, status: LogStatus): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, pendingHabitId: habitId }));

      try {
        await putHabitLog(sessionToken, habitId, dateIso, status);
        await load();
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          pendingHabitId: null,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível salvar o registro.",
        }));
        return false;
      }
    },
    [dateIso, load, sessionToken],
  );

  const clear = useCallback(
    async (habitId: number): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, pendingHabitId: habitId }));

      try {
        await deleteHabitLog(sessionToken, habitId, dateIso);
        await load();
        return true;
      } catch (error: unknown) {
        setState((current) => ({
          ...current,
          pendingHabitId: null,
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível remover o registro.",
        }));
        return false;
      }
    },
    [dateIso, load, sessionToken],
  );

  const reload = useCallback(async () => {
    await load();
  }, [load]);

  return { ...state, mark, clear, reload };
}

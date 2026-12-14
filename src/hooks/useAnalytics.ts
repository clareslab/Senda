import { useCallback, useEffect, useState } from "react";

import type {
  AnalyticsOverview,
  CategoryPerformance,
  DailyAnalytics,
  HabitPerformance,
  PeriodAnalytics,
} from "../../shared/types/analytics";
import { addDays, getTodayIso } from "../../shared/lib/dates";
import {
  ApiRequestError,
  fetchAnalyticsCategories,
  fetchAnalyticsDaily,
  fetchAnalyticsHabits,
  fetchAnalyticsOverview,
  fetchAnalyticsWeekly,
} from "../services/api";

export type AnalyticsStatus = "loading" | "ready" | "error";

export interface AnalyticsState {
  status: AnalyticsStatus;
  period: "week" | "month" | "all";
  overview: AnalyticsOverview | null;
  daily: DailyAnalytics[];
  habits: HabitPerformance[];
  categories: CategoryPerformance[];
  weekly: PeriodAnalytics[];
  errorMessage: string | null;
}

export interface AnalyticsActions {
  setPeriod: (period: "week" | "month" | "all") => void;
  reload: () => Promise<void>;
}

const INITIAL_STATE: AnalyticsState = {
  status: "loading",
  period: "week",
  overview: null,
  daily: [],
  habits: [],
  categories: [],
  weekly: [],
  errorMessage: null,
};

export function useAnalytics(
  sessionToken: string | null,
): AnalyticsState & AnalyticsActions {
  const [state, setState] = useState<AnalyticsState>(INITIAL_STATE);

  const load = useCallback(
    async (period: "week" | "month" | "all", signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      const todayIso = getTodayIso();
      const fromIso = addDays(todayIso, -29);

      try {
        const [overview, daily, habits, categories, weekly] = await Promise.all([
          fetchAnalyticsOverview(sessionToken, period, signal),
          fetchAnalyticsDaily(sessionToken, fromIso, todayIso, signal),
          fetchAnalyticsHabits(sessionToken, fromIso, todayIso, signal),
          fetchAnalyticsCategories(sessionToken, fromIso, todayIso, signal),
          fetchAnalyticsWeekly(sessionToken, fromIso, todayIso, signal),
        ]);

        setState({
          status: "ready",
          period,
          overview,
          daily,
          habits,
          categories,
          weekly,
          errorMessage: null,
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
              : "Não foi possível carregar os indicadores.",
        }));
      }
    },
    [sessionToken],
  );

  useEffect(() => {
    const controller = new AbortController();

    void load(state.period, controller.signal);

    return () => controller.abort();
  }, [load, state.period]);

  const setPeriod = useCallback((period: "week" | "month" | "all") => {
    setState((current) => ({ ...current, period }));
  }, []);

  const reload = useCallback(async () => {
    await load(state.period);
  }, [load, state.period]);

  return { ...state, setPeriod, reload };
}

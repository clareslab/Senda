import { useCallback, useEffect, useState } from "react";

import type {
  Achievement,
  GamificationSummary,
  PointsHistoryEntry,
} from "../../shared/types/gamification";
import {
  ApiRequestError,
  fetchAchievements,
  fetchGamificationSummary,
  fetchPointsHistory,
} from "../services/api";

export type GamificationStatus = "loading" | "ready" | "error";

export interface GamificationState {
  status: GamificationStatus;
  summary: GamificationSummary | null;
  achievements: Achievement[];
  history: PointsHistoryEntry[];
  errorMessage: string | null;
}

export interface GamificationActions {
  reload: () => Promise<void>;
}

const INITIAL_STATE: GamificationState = {
  status: "loading",
  summary: null,
  achievements: [],
  history: [],
  errorMessage: null,
};

export function useGamification(
  sessionToken: string | null,
): GamificationState & GamificationActions {
  const [state, setState] = useState<GamificationState>(INITIAL_STATE);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      try {
        const [summary, achievements, history] = await Promise.all([
          fetchGamificationSummary(sessionToken, signal),
          fetchAchievements(sessionToken, signal),
          fetchPointsHistory(sessionToken, 20, signal),
        ]);

        setState({
          status: "ready",
          summary,
          achievements,
          history,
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
              : "Não foi possível carregar sua evolução.",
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

  const reload = useCallback(async () => {
    await load();
  }, [load]);

  return { ...state, reload };
}

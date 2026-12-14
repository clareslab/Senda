import { useCallback, useEffect, useState } from "react";

import type { CalendarDay } from "../../shared/types/habits";
import { getMonthEndIso, getMonthStartIso } from "../../shared/lib/dates";
import { ApiRequestError, fetchCalendar } from "../services/api";

export type CalendarStatus = "loading" | "ready" | "error";

export interface CalendarState {
  status: CalendarStatus;
  days: CalendarDay[];
  errorMessage: string | null;
}

export interface CalendarActions {
  reload: () => Promise<void>;
}

interface CalendarStore {
  status: CalendarStatus;
  loadedMonth: string | null;
  days: CalendarDay[];
  errorMessage: string | null;
}

export function useCalendar(
  sessionToken: string | null,
  monthIso: string,
): CalendarState & CalendarActions {
  const [store, setStore] = useState<CalendarStore>({
    status: "loading",
    loadedMonth: null,
    days: [],
    errorMessage: null,
  });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      try {
        const days = await fetchCalendar(
          sessionToken,
          getMonthStartIso(monthIso),
          getMonthEndIso(monthIso),
          signal,
        );
        setStore((current) => ({
          ...current,
          status: "ready",
          loadedMonth: monthIso,
          days,
          errorMessage: null,
        }));
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setStore((current) => ({
          ...current,
          status: "error",
          loadedMonth: monthIso,
          days: [],
          errorMessage:
            error instanceof ApiRequestError
              ? error.message
              : "Não foi possível carregar o calendário.",
        }));
      }
    },
    [monthIso, sessionToken],
  );

  useEffect(() => {
    const controller = new AbortController();

    void load(controller.signal);

    return () => controller.abort();
  }, [load]);

  const reload = useCallback(async () => {
    setStore((current) => ({ ...current, status: "loading" }));
    await load();
  }, [load]);

  const isCurrentMonth = store.loadedMonth === monthIso;

  return {
    status: isCurrentMonth ? store.status : "loading",
    days: isCurrentMonth ? store.days : [],
    errorMessage: store.errorMessage,
    reload,
  };
}

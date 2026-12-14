import { useCallback, useEffect, useState } from "react";

import type {
  NotificationSettings,
  NotificationSettingsPatch,
} from "../../shared/types/notifications";
import {
  ApiRequestError,
  fetchNotificationSettings,
  updateNotificationSettings,
} from "../services/api";

export type NotificationSettingsStatus = "loading" | "ready" | "error";

export interface NotificationSettingsState {
  status: NotificationSettingsStatus;
  settings: NotificationSettings | null;
  errorMessage: string | null;
  isSaving: boolean;
}

export interface NotificationSettingsActions {
  save: (patch: NotificationSettingsPatch) => Promise<boolean>;
  reload: () => Promise<void>;
}

export function useNotificationSettings(
  sessionToken: string | null,
): NotificationSettingsState & NotificationSettingsActions {
  const [state, setState] = useState<NotificationSettingsState>({
    status: "loading",
    settings: null,
    errorMessage: null,
    isSaving: false,
  });

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionToken) {
        return;
      }

      try {
        const settings = await fetchNotificationSettings(sessionToken, signal);
        setState((current) => ({
          ...current,
          status: "ready",
          settings,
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
              : "Não foi possível carregar as preferências.",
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

  const save = useCallback(
    async (patch: NotificationSettingsPatch): Promise<boolean> => {
      if (!sessionToken) {
        return false;
      }

      setState((current) => ({ ...current, isSaving: true }));

      try {
        const settings = await updateNotificationSettings(
          sessionToken,
          patch,
        );
        setState((current) => ({
          ...current,
          status: "ready",
          settings,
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
              : "Não foi possível salvar as preferências.",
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

  return { ...state, save, reload };
}

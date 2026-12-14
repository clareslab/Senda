import { useCallback, useEffect, useRef, useState } from "react";

import type { AuthenticatedUser } from "../../shared/types/api";
import {
  ApiRequestError,
  completeOnboarding as requestOnboardingCompletion,
  createSession,
  fetchAuthenticatedUser,
} from "../services/api";
import { getInitData } from "../services/telegram";

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthenticatedUser; sessionToken: string }
  | { status: "error"; code: string; message: string };

export interface AuthenticatedSession {
  state: AuthState;
  isCompletingOnboarding: boolean;
  completeOnboarding: () => Promise<boolean>;
}

const TELEGRAM_REQUIRED_MESSAGE =
  "Abra o Habit App dentro do Telegram para validar sua sessão.";

export function useAuthenticatedUser(): AuthenticatedSession {
  const initData = getInitData();
  const [state, setState] = useState<AuthState>(() =>
    initData
      ? { status: "loading" }
      : {
          status: "error",
          code: "TELEGRAM_CONTEXT_MISSING",
          message: TELEGRAM_REQUIRED_MESSAGE,
        },
  );
  const [isCompletingOnboarding, setIsCompletingOnboarding] = useState(false);
  const sessionToken = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    if (!initData) {
      return () => controller.abort();
    }

    createSession(initData, controller.signal)
      .then((session) => {
        sessionToken.current = session.token;
        return fetchAuthenticatedUser(session.token, controller.signal);
      })
      .then((user) => {
        setState({
          status: "authenticated",
          user,
          sessionToken: sessionToken.current as string,
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        if (error instanceof ApiRequestError) {
          setState({ status: "error", code: error.code, message: error.message });
          return;
        }

        setState({
          status: "error",
          code: "REQUEST_FAILED",
          message: "Não foi possível conectar à API. Tente novamente em instantes.",
        });
      });

    return () => controller.abort();
  }, [initData]);

  const completeOnboarding = useCallback(async (): Promise<boolean> => {
    const token = sessionToken.current;

    if (!token) {
      return false;
    }

    setIsCompletingOnboarding(true);

    try {
      const user = await requestOnboardingCompletion(token);
      setState({ status: "authenticated", user, sessionToken: token });
      return true;
    } catch (error: unknown) {
      if (error instanceof ApiRequestError) {
        setState({ status: "error", code: error.code, message: error.message });
        return false;
      }

      setState({
        status: "error",
        code: "REQUEST_FAILED",
        message: "Não foi possível salvar seu progresso. Tente novamente.",
      });
      return false;
    } finally {
      setIsCompletingOnboarding(false);
    }
  }, []);

  return { state, isCompletingOnboarding, completeOnboarding };
}

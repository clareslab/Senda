import { useEffect, useState } from "react";

import type { AuthenticatedUser } from "../../shared/types/api";
import { ApiRequestError, createSession, fetchAuthenticatedUser } from "../services/api";
import { getInitData } from "../services/telegram";

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: AuthenticatedUser }
  | { status: "error"; code: string; message: string };

const TELEGRAM_REQUIRED_MESSAGE =
  "Abra o Habit App dentro do Telegram para validar sua sessão.";

export function useAuthenticatedUser(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    const initData = getInitData();

    if (!initData) {
      setState({
        status: "error",
        code: "TELEGRAM_CONTEXT_MISSING",
        message: TELEGRAM_REQUIRED_MESSAGE,
      });
      return () => controller.abort();
    }

    createSession(initData, controller.signal)
      .then((session) => fetchAuthenticatedUser(session.token, controller.signal))
      .then((user) => {
        setState({ status: "authenticated", user });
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
  }, []);

  return state;
}

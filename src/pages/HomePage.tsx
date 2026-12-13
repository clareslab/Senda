import { AppLayout } from "../app/AppLayout";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { StatusCard } from "../components/StatusCard";
import { UserCard } from "../components/UserCard";
import { useAuthenticatedUser } from "../hooks/useAuthenticatedUser";

export function HomePage() {
  const authState = useAuthenticatedUser();

  const status =
    authState.status === "authenticated"
      ? "online"
      : authState.status === "loading"
        ? "checking"
        : "offline";

  return (
    <AppLayout>
      <StatusCard status={status} />

      {authState.status === "loading" ? (
        <LoadingState message="Validando sua autenticação do Telegram..." />
      ) : null}

      {authState.status === "authenticated" ? (
        <UserCard user={authState.user} />
      ) : null}

      {authState.status === "error" ? (
        <ErrorState
          title="Não foi possível validar sua sessão"
          message={authState.message}
          code={authState.code}
        />
      ) : null}
    </AppLayout>
  );
}

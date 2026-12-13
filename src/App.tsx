import { useEffect } from "react";

import { AppShell } from "./app/AppShell";
import { getSectionLabel, getSectionSubtitle } from "./app/navigation";
import { ErrorState } from "./components/ErrorState";
import { LoadingState } from "./components/LoadingState";
import { useAppSection } from "./hooks/useAppSection";
import { useAuthenticatedUser } from "./hooks/useAuthenticatedUser";
import { CalendarPage } from "./pages/CalendarPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ProgressPage } from "./pages/ProgressPage";
import { TodayPage } from "./pages/TodayPage";
import { initializeTelegram } from "./services/telegram";

export function App() {
  useEffect(() => {
    initializeTelegram();
  }, []);

  const authState = useAuthenticatedUser();
  const { activeSection, selectSection } = useAppSection();

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={selectSection}
      title={getSectionLabel(activeSection)}
      subtitle={getSectionSubtitle(activeSection)}
    >
      {authState.status === "loading" ? (
        <LoadingState message="Validando sua autenticação do Telegram..." />
      ) : null}

      {authState.status === "error" ? (
        <ErrorState
          title="Não foi possível validar sua sessão"
          message={authState.message}
          code={authState.code}
        />
      ) : null}

      {authState.status === "authenticated" ? (
        <>
          {activeSection === "today" ? <TodayPage /> : null}
          {activeSection === "calendar" ? <CalendarPage /> : null}
          {activeSection === "progress" ? <ProgressPage /> : null}
          {activeSection === "profile" ? (
            <ProfilePage user={authState.user} />
          ) : null}
        </>
      ) : null}
    </AppShell>
  );
}

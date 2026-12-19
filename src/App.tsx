import { useEffect, useState } from "react";

import { AppShell } from "./app/AppShell";
import {
  DEFAULT_SECTION,
  getSectionLabel,
  getSectionSubtitle,
  type AppSection,
} from "./app/navigation";
import { StatusState } from "./components/StatusState";
import { useAuthenticatedUser } from "./hooks/useAuthenticatedUser";
import { useHabits } from "./hooks/useHabits";
import { CalendarPage } from "./pages/CalendarPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ProgressPage } from "./pages/ProgressPage";
import { TodayPage } from "./pages/TodayPage";
import { initializeTelegram } from "./services/telegram";

export function App() {
  useEffect(() => {
    initializeTelegram();
  }, []);

  const [activeSection, selectSection] = useState<AppSection>(DEFAULT_SECTION);
  const {
    state: authState,
    isCompletingOnboarding,
    completeOnboarding,
  } = useAuthenticatedUser();
  const habitsState = useHabits(
    authState.status === "authenticated" ? authState.sessionToken : null,
  );

  const isOnboarding =
    authState.status === "authenticated" && !authState.user.onboardingCompleted;

  const title = isOnboarding
    ? "Bem-vindo"
    : getSectionLabel(activeSection);
  const subtitle = isOnboarding
    ? "Vamos começar?"
    : getSectionSubtitle(activeSection);

  return (
    <AppShell
      activeSection={activeSection}
      onSelectSection={selectSection}
      title={title}
      subtitle={subtitle}
      hideNavigation={isOnboarding}
    >
      {authState.status === "loading" ? (
        <StatusState
          status="loading"
          message="Validando sua autenticação do Telegram..."
        />
      ) : null}

      {authState.status === "error" ? (
        <StatusState
          status="error"
          title="Não foi possível validar sua sessão"
          message={authState.message}
          code={authState.code}
        />
      ) : null}

      {authState.status === "authenticated" && isOnboarding ? (
        <OnboardingPage
          habitsState={habitsState}
          onComplete={() => {
            void completeOnboarding();
          }}
          isSubmitting={isCompletingOnboarding}
        />
      ) : null}

      {authState.status === "authenticated" && !isOnboarding ? (
        <>
          {activeSection === "today" ? (
            <TodayPage
              habitsState={habitsState}
              sessionToken={authState.sessionToken}
            />
          ) : null}
          {activeSection === "calendar" ? (
            <CalendarPage sessionToken={authState.sessionToken} />
          ) : null}
          {activeSection === "progress" ? (
            <ProgressPage
              sessionToken={authState.sessionToken}
              habits={habitsState.habits}
            />
          ) : null}
          {activeSection === "profile" ? (
            <ProfilePage
              user={authState.user}
              habitCount={habitsState.habits.length}
              sessionToken={authState.sessionToken}
            />
          ) : null}
        </>
      ) : null}
    </AppShell>
  );
}

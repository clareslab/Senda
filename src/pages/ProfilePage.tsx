import type { AuthenticatedUser } from "../../shared/types/api";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { SectionTitle } from "../components/ui/SectionTitle";

interface ProfilePageProps {
  user: AuthenticatedUser;
  habitCount: number;
}

export function ProfilePage({ user, habitCount }: ProfilePageProps) {
  const displayName = user.firstName ?? user.username ?? "Usuário do Telegram";

  return (
    <>
      <Card>
        <SectionTitle title="Usuário autenticado" />
        <p className="mt-3 text-lg font-semibold text-content">{displayName}</p>
        {user.username ? (
          <p className="text-sm text-content-muted">@{user.username}</p>
        ) : null}
      </Card>

      <Card>
        <SectionTitle title="Preferências" />
        <dl className="mt-3 flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-content-muted">Fuso horário</dt>
            <dd className="font-medium text-content">{user.timezone}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-content-muted">Onboarding</dt>
            <dd>
              {user.onboardingCompleted ? (
                <Badge tone="success">Concluído</Badge>
              ) : (
                <Badge tone="warning">Pendente</Badge>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-content-muted">Hábitos ativos</dt>
            <dd className="font-medium text-content">{habitCount}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-content-muted">Membro desde</dt>
            <dd className="font-medium text-content">
              {new Date(user.createdAt).toLocaleDateString("pt-BR")}
            </dd>
          </div>
        </dl>
      </Card>
    </>
  );
}

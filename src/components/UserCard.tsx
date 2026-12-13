import type { AuthenticatedUser } from "../../shared/types/api";

interface UserCardProps {
  user: AuthenticatedUser;
}

export function UserCard({ user }: UserCardProps) {
  const displayName = user.firstName ?? user.username ?? "Usuário do Telegram";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
        Usuário autenticado
      </p>
      <p className="mt-1 text-lg font-semibold text-slate-900">{displayName}</p>
      {user.username ? (
        <p className="text-sm text-slate-500">@{user.username}</p>
      ) : null}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-slate-400">Fuso horário</dt>
          <dd className="text-slate-700">{user.timezone}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Onboarding</dt>
          <dd className="text-slate-700">
            {user.onboardingCompleted ? "Concluído" : "Pendente"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

import { useState } from "react";

import type { AuthenticatedUser } from "../../shared/types/api";
import type { NotificationSettings } from "../../shared/types/notifications";
import { NOTIFICATION_SLOTS } from "../../shared/lib/notifications";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { SectionTitle } from "../components/ui/SectionTitle";
import { useNotificationSettings } from "../hooks/useNotificationSettings";
import { applyNotificationDraft } from "../lib/notificationDraft";

interface ProfilePageProps {
  user: AuthenticatedUser;
  habitCount: number;
  sessionToken: string | null;
}

export function ProfilePage({
  user,
  habitCount,
  sessionToken,
}: ProfilePageProps) {
  const notifications = useNotificationSettings(sessionToken);
  const [draft, setDraft] = useState<NotificationSettings | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const settings = draft ?? notifications.settings;

  const displayName = user.firstName ?? user.username ?? "Usuário do Telegram";

  async function handleSave() {
    if (!settings) {
      return;
    }

    const saved = await notifications.save(settings);

    if (saved) {
      setDraft(null);
      setSavedMessage("Preferências salvas.");
    } else {
      setSavedMessage(null);
    }
  }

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
        <SectionTitle title="Notificações" />
        <p className="mt-2 text-sm text-content-muted">
          O bot envia lembretes privados. O secundário só sai quando ainda
          existem hábitos pendentes no dia.
        </p>

        {notifications.status === "loading" ? (
          <p className="mt-3 text-sm text-content-muted">
            Carregando preferências...
          </p>
        ) : null}

        {notifications.status === "error" ? (
          <div className="mt-3 flex flex-col gap-2">
            <p className="text-sm text-danger">
              {notifications.errorMessage ?? "Tente novamente em instantes."}
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void notifications.reload()}
            >
              Tentar novamente
            </Button>
          </div>
        ) : null}

        {settings ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-content">
                  Lembrete principal
                </span>
                <span className="text-xs text-content-muted">
                  Padrão: 20:00
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.primaryEnabled}
                aria-label="Ativar lembrete principal"
                onClick={() =>
                  setDraft((current) =>
                    applyNotificationDraft(current, notifications.settings, {
                      primaryEnabled: !settings.primaryEnabled,
                    }),
                  )
                }
                className={`relative h-7 w-12 rounded-full transition-colors ${settings.primaryEnabled ? "bg-accent" : "bg-surface-elevated"}`}
              >
                <span
                  className={`absolute top-1 size-5 rounded-full bg-white transition-all ${settings.primaryEnabled ? "left-6" : "left-1"}`}
                />
              </button>
            </div>

            <label className="flex items-center justify-between gap-3">
              <span className="text-sm text-content-muted">Horário</span>
              <select
                value={settings.primaryTime}
                onChange={(event) =>
                  setDraft((current) =>
                    applyNotificationDraft(current, notifications.settings, {
                      primaryTime: event.target.value,
                    }),
                  )
                }
                className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
              >
                {NOTIFICATION_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-content">
                  Lembrete secundário
                </span>
                <span className="text-xs text-content-muted">
                  Padrão: 08:00
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.secondaryEnabled}
                aria-label="Ativar lembrete secundário"
                onClick={() =>
                  setDraft((current) =>
                    applyNotificationDraft(current, notifications.settings, {
                      secondaryEnabled: !settings.secondaryEnabled,
                    }),
                  )
                }
                className={`relative h-7 w-12 rounded-full transition-colors ${settings.secondaryEnabled ? "bg-accent" : "bg-surface-elevated"}`}
              >
                <span
                  className={`absolute top-1 size-5 rounded-full bg-white transition-all ${settings.secondaryEnabled ? "left-6" : "left-1"}`}
                />
              </button>
            </div>

            <label className="flex items-center justify-between gap-3">
              <span className="text-sm text-content-muted">Horário</span>
              <select
                value={settings.secondaryTime}
                onChange={(event) =>
                  setDraft((current) =>
                    applyNotificationDraft(current, notifications.settings, {
                      secondaryTime: event.target.value,
                    }),
                  )
                }
                className="min-h-11 rounded-control border border-border/60 bg-surface-elevated px-3 text-sm text-content outline-none focus:border-accent"
              >
                {NOTIFICATION_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>

            {notifications.errorMessage ? (
              <p className="text-sm text-danger">{notifications.errorMessage}</p>
            ) : null}

            {savedMessage ? (
              <Badge tone="success">{savedMessage}</Badge>
            ) : null}

            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={notifications.isSaving}
              fullWidth
            >
              {notifications.isSaving ? "Salvando..." : "Salvar preferências"}
            </Button>
          </div>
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

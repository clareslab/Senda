export type ApplicationStatus = "checking" | "online" | "offline";

interface StatusCardProps {
  status: ApplicationStatus;
}

const STATUS_CONTENT: Record<
  ApplicationStatus,
  { label: string; description: string; badgeClass: string }
> = {
  checking: {
    label: "Conectando",
    description: "Validando a sessão do Telegram.",
    badgeClass: "bg-slate-200 text-slate-600",
  },
  online: {
    label: "Online",
    description: "API e banco de dados respondendo.",
    badgeClass: "bg-emerald-100 text-emerald-700",
  },
  offline: {
    label: "Indisponível",
    description: "Não foi possível validar sua sessão.",
    badgeClass: "bg-red-100 text-red-700",
  },
};

export function StatusCard({ status }: StatusCardProps) {
  const content = STATUS_CONTENT[status];

  return (
    <section className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          Status do aplicativo
        </p>
        <p className="mt-1 text-sm text-slate-600">{content.description}</p>
      </div>
      <span
        className={`rounded-full px-3 py-1 text-xs font-semibold ${content.badgeClass}`}
      >
        {content.label}
      </span>
    </section>
  );
}

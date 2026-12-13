import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border/70 bg-surface-elevated/60 px-5 py-8 text-center">
      {icon ? (
        <span className="text-3xl leading-none" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <h3 className="text-base font-semibold text-content">{title}</h3>
      <p className="max-w-xs text-sm text-content-muted">{description}</p>
      {action}
    </div>
  );
}

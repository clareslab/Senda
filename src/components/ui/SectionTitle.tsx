import type { ReactNode } from "react";

interface SectionTitleProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function SectionTitle({
  title,
  description,
  action,
}: SectionTitleProps) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold tracking-tight text-content">
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-content-muted">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

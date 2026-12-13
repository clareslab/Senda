import type { ReactNode } from "react";

import { BottomNavigation } from "./BottomNavigation";
import type { AppSection } from "./navigation";

interface AppShellProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  title: string;
  subtitle?: string;
  hideNavigation?: boolean;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  title,
  subtitle,
  hideNavigation = false,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-surface">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 sm:px-6">
        <header className="flex flex-col gap-1 pt-5 pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-content">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm text-content-muted">{subtitle}</p>
          ) : null}
        </header>
        <main className="flex flex-1 flex-col gap-4 pb-6">{children}</main>
      </div>
      {hideNavigation ? null : (
        <BottomNavigation
          activeSection={activeSection}
          onSelect={onSelectSection}
        />
      )}
    </div>
  );
}

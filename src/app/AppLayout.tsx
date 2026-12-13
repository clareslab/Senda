import type { ReactNode } from "react";

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 px-4 pt-6 pb-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Habit App
        </h1>
        <p className="text-sm text-slate-500">
          Fundação segura para o seu acompanhamento de hábitos.
        </p>
      </header>
      <main className="flex flex-1 flex-col gap-4">{children}</main>
      <footer className="pt-2 text-center text-xs text-slate-400">
        Fase 1 · acesso exclusivo via Telegram
      </footer>
    </div>
  );
}

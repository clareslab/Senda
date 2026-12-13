import type { AppSection } from "./navigation";
import { APP_SECTIONS } from "./navigation";

interface BottomNavigationProps {
  activeSection: AppSection;
  onSelect: (section: AppSection) => void;
}

export function BottomNavigation({
  activeSection,
  onSelect,
}: BottomNavigationProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="sticky bottom-0 z-10 border-t border-border/60 bg-surface-header/95 backdrop-blur"
    >
      <ul className="mx-auto flex w-full max-w-md items-stretch justify-between px-2 pb-[env(safe-area-inset-bottom)]">
        {APP_SECTIONS.map((section) => {
          const isActive = section.id === activeSection;

          return (
            <li key={section.id} className="flex-1">
              <button
                type="button"
                onClick={() => onSelect(section.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-control text-xs font-medium transition-colors ${isActive ? "text-link" : "text-content-muted"}`}
              >
                <span aria-hidden="true" className="text-base leading-none">
                  {section.icon}
                </span>
                <span>{section.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

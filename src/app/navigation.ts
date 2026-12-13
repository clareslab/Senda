export type AppSection = "today" | "calendar" | "progress" | "profile";

export interface AppSectionDefinition {
  id: AppSection;
  label: string;
  icon: string;
}

export const APP_SECTIONS: AppSectionDefinition[] = [
  { id: "today", label: "Hoje", icon: "✓" },
  { id: "calendar", label: "Calendário", icon: "▦" },
  { id: "progress", label: "Evolução", icon: "↗" },
  { id: "profile", label: "Perfil", icon: "☺" },
];

export const DEFAULT_SECTION: AppSection = "today";

export const SECTION_SUBTITLES: Record<AppSection, string> = {
  today: "Acompanhe seus hábitos de hoje.",
  calendar: "Histórico diário e progresso por data.",
  progress: "Sequências, pontos e níveis.",
  profile: "Seus dados e preferências.",
};

export function getSectionSubtitle(section: AppSection): string {
  return SECTION_SUBTITLES[section];
}

export function isAppSection(value: string): value is AppSection {
  return APP_SECTIONS.some((section) => section.id === value);
}

export function getSectionLabel(section: AppSection): string {
  return (
    APP_SECTIONS.find((definition) => definition.id === section)?.label ?? "Hoje"
  );
}

export function getNextSection(section: AppSection): AppSection {
  const index = APP_SECTIONS.findIndex(
    (definition) => definition.id === section,
  );

  if (index === -1) {
    return DEFAULT_SECTION;
  }

  return APP_SECTIONS[(index + 1) % APP_SECTIONS.length]?.id ?? DEFAULT_SECTION;
}

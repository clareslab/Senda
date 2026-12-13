import { useState } from "react";

import type { AppSection } from "../app/navigation";
import { DEFAULT_SECTION } from "../app/navigation";

export function useAppSection(): {
  activeSection: AppSection;
  selectSection: (section: AppSection) => void;
} {
  const [activeSection, setActiveSection] = useState<AppSection>(
    DEFAULT_SECTION,
  );

  return {
    activeSection,
    selectSection: setActiveSection,
  };
}

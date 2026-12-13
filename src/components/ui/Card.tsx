import type { ReactNode } from "react";

interface CardProps {
  children: ReactNode;
  className?: string;
  as?: "section" | "article" | "div";
}

export function Card({ children, className = "", as = "section" }: CardProps) {
  const Component = as;

  return (
    <Component
      className={`rounded-card border border-border/60 bg-surface-elevated p-4 shadow-sm ${className}`.trim()}
    >
      {children}
    </Component>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost";

interface ButtonProps {
  children: string;
  onClick?: () => void;
  variant?: ButtonVariant;
  type?: "button" | "submit";
  disabled?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-content",
  secondary: "bg-surface text-content border border-border/60",
  ghost: "bg-transparent text-link",
};

export function Button({
  children,
  onClick,
  variant = "primary",
  type = "button",
  disabled = false,
  fullWidth = false,
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-11 items-center justify-center rounded-control px-4 text-sm font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${fullWidth ? "w-full" : ""}`.trim()}
    >
      {children}
    </button>
  );
}

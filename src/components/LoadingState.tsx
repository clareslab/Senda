interface LoadingStateProps {
  message: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-border/60 border-t-accent"
      />
      <p className="text-sm text-content-muted">{message}</p>
    </div>
  );
}

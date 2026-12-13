interface ErrorStateProps {
  title: string;
  message: string;
  code?: string;
}

export function ErrorState({ title, message, code }: ErrorStateProps) {
  return (
    <div className="rounded-card border border-danger/40 bg-danger/10 p-4 text-left">
      <h2 className="text-sm font-semibold text-danger">{title}</h2>
      <p className="mt-1 text-sm text-content-muted">{message}</p>
      {code ? (
        <p className="mt-2 font-mono text-xs text-content-muted">{code}</p>
      ) : null}
    </div>
  );
}

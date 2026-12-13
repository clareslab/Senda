interface ErrorStateProps {
  title: string;
  message: string;
  code?: string;
}

export function ErrorState({ title, message, code }: ErrorStateProps) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-left">
      <h2 className="text-sm font-semibold text-red-700">{title}</h2>
      <p className="mt-1 text-sm text-red-600">{message}</p>
      {code ? (
        <p className="mt-2 font-mono text-xs text-red-400">{code}</p>
      ) : null}
    </div>
  );
}

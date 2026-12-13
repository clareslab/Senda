interface LoadingStateProps {
  message: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-slate-300 border-t-sky-500"
      />
      <p className="text-sm text-slate-500">{message}</p>
    </div>
  );
}

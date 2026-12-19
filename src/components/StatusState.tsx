type StatusStateProps =
  | { status: "loading"; message: string }
  | { status: "error"; title: string; message: string; code?: string };

export function StatusState(props: StatusStateProps) {
  if (props.status === "loading") {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <span
          aria-hidden="true"
          className="size-8 animate-spin rounded-full border-2 border-border/60 border-t-accent"
        />
        <p className="text-sm text-content-muted">{props.message}</p>
      </div>
    );
  }

  return (
    <div className="rounded-card border border-danger/40 bg-danger/10 p-4 text-left">
      <h2 className="text-sm font-semibold text-danger">{props.title}</h2>
      <p className="mt-1 text-sm text-content-muted">{props.message}</p>
      {props.code ? (
        <p className="mt-2 font-mono text-xs text-content-muted">{props.code}</p>
      ) : null}
    </div>
  );
}

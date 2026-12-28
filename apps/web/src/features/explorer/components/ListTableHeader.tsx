export function ListTableHeader() {
  return (
    <div className="flex items-center px-4 py-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 text-xs font-semibold text-[var(--text-muted)] select-none">
      <div className="w-4 sm:w-5 shrink-0" />
      <div className="w-8 sm:w-10 shrink-0 flex items-center justify-start">
        <div className="h-4 w-4 rounded border border-slate-600/60 dark:border-slate-500/60 bg-transparent opacity-60" />
      </div>
      <div className="flex-1 min-w-[200px] pr-4">Title</div>
      <div className="w-28 sm:w-32 shrink-0">Type</div>
      <div className="w-32 sm:w-36 shrink-0">Source</div>
      <div className="w-28 sm:w-32 shrink-0">Saved</div>
      <div className="w-24 sm:w-28 shrink-0">Size</div>
      <div className="w-8 sm:w-10 shrink-0 text-right" />
    </div>
  );
}

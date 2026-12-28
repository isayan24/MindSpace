import { Sparkles } from 'lucide-react';

export function ScratchpadLoadingSkeleton() {
  return (
    <div className="bg-drafting-grid relative w-full h-full flex flex-col items-center justify-center bg-transparent overflow-hidden select-none">
      {/* Floating Center Plate */}
      <div className="reg-plate relative z-10 flex items-center gap-3 px-5 py-3 bg-[var(--surface)] border-[length:var(--theme-border-width,1px)] border-[var(--border)]">
        <div className="p-2 rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]">
          <Sparkles className="w-4 h-4 animate-spin" style={{ animationDuration: '3s' }} />
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] font-semibold text-[var(--text-primary)]">
            Initializing Whiteboard
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">
            Loading canvas engine & local state...
          </span>
        </div>
      </div>
    </div>
  );
}

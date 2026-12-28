import { AlertCircle } from 'lucide-react';
import { MindSpaceArchMark } from '../layout/MindSpaceArchMark';
import { ReferenceSignInButton } from './ReferenceSignInButton';

interface ReferenceSignInCardProps {
  error: string | null;
  loading: boolean;
  onGoogleLogin: () => void;
}

export function ReferenceSignInCard({
  error,
  loading,
  onGoogleLogin,
}: ReferenceSignInCardProps) {
  return (
    <section
      className="zine-plate-shadow relative z-10 w-full overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface)] editorial-rise"
      style={{ animationDelay: '140ms' }}
    >
      {/* Print header strip */}
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-well)] px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
        <span className="flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--zine-cinnabar)]" />
          MindSpace · Desk
        </span>
        <span className="text-[var(--text-secondary)]">Sign In</span>
      </div>

      <div className="px-6 py-8 sm:px-9 sm:py-9">
        <div className="flex flex-col items-center text-center">
          <MindSpaceArchMark size={48} className="mb-3.5" />

          <h1 className="font-anton text-[40px] font-normal uppercase leading-none tracking-[0.025em] text-[var(--text-primary)]">
            MindSpace
          </h1>

          <p className="mt-3 max-w-[336px] text-balance text-[14px] leading-[1.52] text-[var(--text-secondary)]">
            Everything you find, one calm place to think. Save pages, highlight lines, and sketch beside them.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="zine-fade-slide mt-5 flex items-start gap-2.5 rounded-[4px] border border-[var(--primary-border)] bg-[var(--primary-soft)] p-3 text-left text-[12.5px] leading-snug text-[var(--primary)]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-7">
          <ReferenceSignInButton loading={loading} onClick={onGoogleLogin} />
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-t border-[var(--border-subtle)] pt-5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
            <span className="h-1 w-1 rounded-full bg-[var(--zine-cobalt)]" />
            Your folders
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
            <span className="h-1 w-1 rounded-full bg-[var(--zine-marigold)]" />
            Web &amp; desktop
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
            <span className="h-1 w-1 rounded-full bg-[var(--zine-cinnabar)]" />
            Private by default
          </span>
        </div>
      </div>
    </section>
  );
}

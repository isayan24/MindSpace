import { useEffect, useState } from 'react';
import { Cloud, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/utils';
import { MindSpaceArchMark } from './MindSpaceArchMark';

interface AppLoadingScreenProps {
  message?: string;
  fullScreen?: boolean;
}

const LOADING_PHASES = [
  'Opening your desk…',
  'Gathering saved pages…',
  'Syncing workspaces…',
] as const;

export function AppLoadingScreen({
  message,
  fullScreen = true,
}: AppLoadingScreenProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const isWaking = elapsedSeconds >= 3;
  const activePhase = message ?? LOADING_PHASES[Math.min(elapsedSeconds, LOADING_PHASES.length - 1)];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'relative flex flex-col items-center justify-center px-4 py-8 text-center select-none',
        fullScreen
          ? 'zine-desk-bg min-h-svh w-full'
          : 'flex-1 h-full min-h-[360px] w-full bg-transparent',
      )}
    >
      {/* Stacked paper card wrapper */}
      <div className="relative z-10 w-full max-w-[360px] editorial-rise">
        {/* Slightly offset sheet peeking behind the main card */}
        <div
          aria-hidden="true"
          className="zine-sheet-back pointer-events-none absolute inset-0 rounded-[8px] border border-[var(--border)] bg-[var(--surface-well)]"
        />

        {/* Primary Zine startup plate */}
        <div className="zine-plate-shadow relative overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--surface)]">
          {/* Small print header strip */}
          <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-well)] px-3.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            <span className="flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--zine-cinnabar)] animate-pulse" />
              MindSpace · Desk
            </span>
            <span className="tabular-nums text-[var(--text-secondary)]">
              {isWaking ? `${elapsedSeconds}s` : 'Loading'}
            </span>
          </div>

          <div className="flex flex-col items-center px-8 py-9">
            <MindSpaceArchMark size={58} animated className="mb-4" />

            <h1 className="font-anton text-[34px] font-normal uppercase leading-none tracking-[0.03em] text-[var(--text-primary)]">
              MindSpace
            </h1>

            {!isWaking ? (
              <div className="mt-5 flex w-full flex-col items-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  {activePhase}
                </p>

                <div className="mt-4 h-[3px] w-48 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)]">
                  <div className="zine-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-[var(--zine-cinnabar)] to-[var(--zine-marigold)]" />
                </div>
              </div>
            ) : (
              <div className="zine-fade-slide mt-5 flex w-full flex-col items-center">
                <div className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-3 py-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--primary)]">
                  <Cloud className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">Waking cloud server · {elapsedSeconds}s</span>
                </div>

                <div className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3 py-2 text-[11.5px] text-[var(--text-secondary)]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--zine-cinnabar)]" />
                  <span>Your workspaces and notes are safe.</span>
                </div>

                <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)]">
                  <div className="zine-progress-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[var(--zine-cinnabar)] to-[var(--zine-marigold)]" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

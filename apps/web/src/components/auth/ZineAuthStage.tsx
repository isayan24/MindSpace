import type { ReactNode } from 'react';
import ThemeToggle from '../ThemeToggle';
import { ZineDeskCollage } from './ZineDeskCollage';

interface ZineAuthStageProps {
  children: ReactNode;
}

export function ZineAuthStage({ children }: ZineAuthStageProps) {
  return (
    <div className="zine-desk-bg relative flex min-h-svh w-full flex-col items-center justify-center px-4 py-12 sm:px-8">
      {/* Top bar with subtle edition mark and theme toggle */}
      <div className="absolute right-4 top-4 z-30 sm:right-6 sm:top-6">
        <ThemeToggle variant="segmented" />
      </div>

      {/* Main split composition */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1120px] grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1.28fr)_minmax(380px,428px)] lg:gap-12">
        {/* Desktop interactive floating desk collage */}
        <ZineDeskCollage />

        {/* Right column / centered mobile card */}
        <div className="relative mx-auto flex w-full max-w-[428px] flex-col items-center">
          {/* Compact peeking mini-artifacts for mobile & tablet */}
          <div
            aria-hidden="true"
            className="pointer-events-none mb-[-6px] flex w-full items-end justify-between px-4 lg:hidden"
          >
            <div className="zine-artifact-shadow w-[132px] -rotate-[5deg] rounded-[4px] border border-[var(--border)] bg-[var(--zine-surface)] px-3 pb-4 pt-2 text-left">
              <div className="font-mono text-[8px] uppercase tracking-[0.12em] text-[var(--zine-cinnabar)]">
                Article
              </div>
              <div className="font-editorial-serif mt-0.5 truncate text-[13px] italic text-[var(--text-primary)]">
                <span className="rounded-[2px] bg-[var(--zine-marigold)]/45 px-1">
                  empty states
                </span>
              </div>
            </div>
            <div
              className="zine-artifact-shadow w-[116px] rotate-[5deg] rounded-[3px] px-3 pb-4 pt-2.5 text-center font-hand text-[12px] leading-tight text-[#36280d]"
              style={{
                background: 'linear-gradient(160deg, #ffe785 0%, #f7d860 100%)',
              }}
            >
              save it here!
            </div>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}

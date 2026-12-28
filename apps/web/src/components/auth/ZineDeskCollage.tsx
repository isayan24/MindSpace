import { useEffect, useRef, useState } from 'react';
import { Highlighter, StickyNote } from 'lucide-react';

const STICKY_NOTES = [
  'where did I\nleave that?',
  'check onboarding\nnotes before 3pm',
  'save this before\nclosing the tab!',
] as const;

export function ZineDeskCollage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState(true);
  const [isInitialMount, setIsInitialMount] = useState(true);
  const [noteIndex, setNoteIndex] = useState(0);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (motionQuery.matches || !pointerQuery.matches) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let raf = 0;

    const tick = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      stage.style.setProperty('--px', currentX.toFixed(4));
      stage.style.setProperty('--py', currentY.toFixed(4));
      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
      }
    };

    const handleMove = (event: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('pointerleave', handleLeave);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerleave', handleLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const handleToggleHighlight = () => {
    setIsInitialMount(false);
    setHighlighted((prev) => !prev);
  };

  const handleCycleNote = () => {
    setNoteIndex((prev) => (prev + 1) % STICKY_NOTES.length);
  };

  const currentNote = STICKY_NOTES[noteIndex];

  return (
    <div
      ref={stageRef}
      aria-label="Preview of MindSpace workspace artifacts"
      className="relative hidden lg:flex lg:min-h-[540px] lg:w-full lg:items-center lg:justify-center select-none"
      style={{ '--px': 0, '--py': 0 } as React.CSSProperties}
    >
      <div className="relative h-[540px] w-full max-w-[600px]">
        {/* Ambient hand-drawn registration accents */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 540"
          fill="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Dashed thread connecting article -> folder -> whiteboard */}
          <path
            d="M 192 225 C 210 295, 215 330, 260 355"
            stroke="var(--zine-cinnabar, #e33529)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.45"
            className="zine-dash-animated"
          />
          <path
            d="M 390 250 C 405 290, 395 320, 370 345"
            stroke="var(--zine-cobalt, #2b52d9)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.38"
            className="zine-dash-animated"
          />
        </svg>

        {/* Small floating cinnabar spark stamp */}
        <div
          aria-hidden="true"
          className="zine-doodle-float pointer-events-none absolute left-[59%] top-[34px] flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--zine-cinnabar)]"
          style={{
            transform:
              'translate3d(calc(var(--px) * -10px), calc(var(--py) * -7px), 0)',
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2c1.2 5.2 3.8 7.8 9 9-5.2 1.2-7.8 3.8-9 9-1.2-5.2-3.8-7.8-9-9 5.2-1.2 7.8-3.8 9-9Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          <span className="opacity-75">Issue 01 · Desk</span>
        </div>

        {/* 1. Article Clipping Card (interactive highlight toggle) */}
        <div
          className="zine-card-settle absolute left-[10px] top-[56px] z-20 w-[308px]"
          style={{
            '--settle-from': '-5deg',
            animationDelay: '60ms',
            transform:
              'translate3d(calc(var(--px) * 11px), calc(var(--py) * 8px), 0)',
          } as React.CSSProperties}
        >
          <div className="zine-float-a">
            <button
              type="button"
              onClick={handleToggleHighlight}
              aria-pressed={highlighted}
              className="zine-collage-card zine-artifact-shadow group block w-full -rotate-[4deg] cursor-pointer rounded-[6px] border border-[var(--border)] bg-[var(--zine-surface)] p-5 text-left"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <span className="flex items-center gap-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-[var(--zine-cinnabar)]">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--zine-cinnabar)]" />
                  Article · Margin
                </span>
                <span className="inline-flex items-center gap-1 rounded-[2px] bg-[var(--surface-well)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)]">
                  <Highlighter className="h-2.5 w-2.5" />
                  {highlighted ? 'Marked' : 'Mark'}
                </span>
              </div>

              <p className="font-editorial-serif mt-3 text-[27px] leading-[1.06] tracking-[-0.015em] text-[var(--text-primary)]">
                The psychology of <em className="italic">empty states</em>
              </p>

              <p className="mt-2.5 text-[12.5px] leading-[1.52] text-[var(--text-secondary)]">
                <span
                  data-active={highlighted}
                  data-initial={isInitialMount}
                  className="zine-marker-highlight font-editorial-serif text-[16.5px] italic text-[var(--text-primary)]"
                >
                  Give people a starting point, not a blank screen.
                </span>
              </p>

              <div className="mt-3.5 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                <span>Ada Ellis · 6 min</span>
                <span className="font-medium text-[var(--zine-cinnabar)]">
                  {highlighted ? 'Click to unmark' : 'Click to highlight'}
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* 2. Dark Whiteboard Sketch Card */}
        <div
          className="zine-card-settle absolute right-[4px] top-[88px] z-10 w-[262px]"
          style={{
            '--settle-from': '5deg',
            animationDelay: '180ms',
            transform:
              'translate3d(calc(var(--px) * -12px), calc(var(--py) * 9px), 0)',
          } as React.CSSProperties}
        >
          <div className="zine-float-b">
            <div className="zine-collage-card zine-artifact-shadow rotate-[4.5deg] overflow-hidden rounded-[8px] border border-[rgba(243,243,233,0.18)] bg-[#191d28] p-4 text-[#f3f3e9]">
              <div className="flex items-center justify-between border-b border-white/10 pb-2 font-mono text-[9px] uppercase tracking-[0.12em] text-white/60">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#f5b82e]" />
                  Whiteboard
                </span>
                <span className="text-[#5ad18a]">Saved</span>
              </div>

              <div className="mt-2 font-hand text-[15px] text-[#f5b82e]">
                First project flow
              </div>

              <svg
                viewBox="0 0 228 112"
                fill="none"
                aria-hidden="true"
                className="mt-1.5 w-full"
              >
                {/* Node 1: Save */}
                <rect
                  x="4"
                  y="14"
                  width="64"
                  height="38"
                  rx="6"
                  stroke="#f3f3e9"
                  strokeWidth="1.4"
                  fill="rgba(255,255,255,0.04)"
                />
                <text
                  x="36"
                  y="37"
                  textAnchor="middle"
                  fill="#f3f3e9"
                  fontSize="11"
                  fontFamily="Virgil, cursive"
                >
                  Save
                </text>

                {/* Node 2: Connect */}
                <rect
                  x="84"
                  y="54"
                  width="70"
                  height="38"
                  rx="6"
                  stroke="#f5b82e"
                  strokeWidth="1.4"
                  fill="rgba(245,184,46,0.1)"
                />
                <text
                  x="119"
                  y="77"
                  textAnchor="middle"
                  fill="#ffe082"
                  fontSize="11"
                  fontFamily="Virgil, cursive"
                >
                  Connect
                </text>

                {/* Node 3: Think */}
                <rect
                  x="162"
                  y="14"
                  width="62"
                  height="38"
                  rx="6"
                  stroke="#6b8cff"
                  strokeWidth="1.4"
                  fill="rgba(107,140,255,0.12)"
                />
                <text
                  x="193"
                  y="37"
                  textAnchor="middle"
                  fill="#c7d5ff"
                  fontSize="11"
                  fontFamily="Virgil, cursive"
                >
                  Think
                </text>

                {/* Flowing dashed arrows */}
                <path
                  d="M 68 33 C 78 33, 76 72, 84 72"
                  stroke="#f5b82e"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="zine-dash-animated"
                />
                <path
                  d="M 154 72 C 160 72, 154 33, 162 33"
                  stroke="#6b8cff"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  className="zine-dash-animated"
                />
              </svg>

              <div className="mt-1 font-hand text-[11px] text-white/55">
                think beside the page →
              </div>
            </div>
          </div>
        </div>

        {/* 3. Cobalt Workspace Folder Card (hover fans paper sheets) */}
        <div
          className="zine-card-settle absolute bottom-[52px] left-[44px] z-30 w-[282px]"
          style={{
            '--settle-from': '-3deg',
            animationDelay: '280ms',
            transform:
              'translate3d(calc(var(--px) * 7px), calc(var(--py) * -8px), 0)',
          } as React.CSSProperties}
        >
          <div className="zine-float-c">
            <div className="group relative -rotate-[2.5deg] cursor-default pt-5 transition-transform duration-300 hover:-translate-y-1.5 hover:rotate-0">
              {/* Folder tab */}
              <div
                aria-hidden="true"
                className="absolute left-0 top-0 h-7 w-[118px] rounded-t-[8px] bg-[#1b38b4]"
                style={{
                  clipPath: 'polygon(0 0, 82% 0, 100% 68%, 100% 100%, 0 100%)',
                }}
              />
              {/* Folder back body */}
              <div
                aria-hidden="true"
                className="relative h-[162px] w-full rounded-[10px] rounded-tl-none bg-[#1733b0] shadow-[0_18px_36px_-14px_rgba(21,48,174,0.5)]"
              >
                {/* Peeking stacked paper sheets that fan on hover */}
                <div
                  className="absolute inset-x-3 top-2 h-16 rounded-[6px] border border-black/10 bg-[#fafaf4] transition-transform duration-300 ease-out group-hover:-translate-y-4 group-hover:-rotate-[2deg]"
                  style={{ boxShadow: '0 -2px 0 #d8d5c8' }}
                />
                <div
                  className="absolute inset-x-2.5 top-3.5 h-16 rounded-[6px] border border-black/10 bg-[#f3f3e9] transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:rotate-[1.5deg]"
                />
              </div>
              {/* Folder front flap */}
              <div
                className="absolute inset-x-0 bottom-0 h-[134px] overflow-hidden rounded-[10px] p-4 text-white"
                style={{
                  background:
                    'linear-gradient(148deg, #4f77ff 0%, #2b52d9 42%, #1937b8 100%)',
                  boxShadow:
                    'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px rgba(17,32,96,0.32)',
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[6px] rounded-[6px] border border-dashed border-white/30"
                />
                <span className="relative block font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/80">
                  01 / Workspace
                </span>
                <div className="relative mt-1 font-anton text-[26px] font-normal uppercase leading-none tracking-[0.02em]">
                  Product Design
                </div>
                <div className="relative mt-6 flex items-end justify-between">
                  {/* Minimal barcode graphic */}
                  <div
                    aria-hidden="true"
                    className="h-4 w-16 opacity-80"
                    style={{
                      background:
                        'repeating-linear-gradient(90deg,#fff 0 1.5px,transparent 1.5px 3.5px,#fff 3.5px 5.5px,transparent 5.5px 8px,#fff 8px 9px,transparent 9px 13px)',
                    }}
                  />
                  <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-white/85">
                    3 folders · 8 saves
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Interactive Taped Marigold Sticky Note (click to cycle) */}
        <div
          className="zine-card-settle absolute bottom-[48px] right-[12px] z-40 w-[184px]"
          style={{
            '--settle-from': '8deg',
            animationDelay: '360ms',
            transform:
              'translate3d(calc(var(--px) * -9px), calc(var(--py) * -10px), 0)',
          } as React.CSSProperties}
        >
          <div className="zine-float-a" style={{ animationDelay: '-4s' }}>
            <button
              type="button"
              onClick={handleCycleNote}
              title="Click for another note"
              className="zine-collage-card zine-artifact-shadow group relative block w-full rotate-[6deg] cursor-pointer rounded-[3px] px-5 pb-5 pt-7 text-center text-[#36280d]"
              style={{
                background: 'linear-gradient(160deg, #ffe785 0%, #f7d860 100%)',
              }}
            >
              <span aria-hidden="true" className="zine-tape" />
              <span className="font-hand block whitespace-pre-line text-[19px] leading-[1.22]">
                {currentNote}
              </span>
              <span
                aria-hidden="true"
                className="mx-auto mt-2.5 block h-[1.5px] w-14 rounded-full bg-[#36280d]/40"
              />
              <span className="mt-2 inline-flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-[#5c4414]/80 group-hover:text-[#36280d]">
                <StickyNote className="h-2.5 w-2.5" />
                {noteIndex + 1}/{STICKY_NOTES.length} · Tap note
              </span>
            </button>
          </div>
        </div>

        {/* Small subtle coordinate / editorial stamp */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[18px] right-[32px] font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
        >
          Tabs · Notes · Sketches → One Desk
        </div>
      </div>
    </div>
  );
}

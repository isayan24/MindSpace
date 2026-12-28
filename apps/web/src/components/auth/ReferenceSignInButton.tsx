import { ArrowRight, Loader2 } from 'lucide-react';

interface ReferenceSignInButtonProps {
  loading: boolean;
  onClick: () => void;
}

export function ReferenceSignInButton({
  loading,
  onClick,
}: ReferenceSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="group inline-flex h-[46px] w-full items-center justify-center gap-2.5 rounded-[4px] border border-[var(--zine-cinnabar)] bg-[var(--zine-cinnabar)] px-5 font-mono text-[12px] font-semibold uppercase tracking-[0.09em] text-[#fafaf4] shadow-[3px_3px_0_rgba(28,27,26,0.16)] transition-all duration-150 hover:-translate-y-[1px] hover:border-[var(--zine-cinnabar-hover)] hover:bg-[var(--zine-cinnabar-hover)] hover:shadow-[4px_4px_0_rgba(28,27,26,0.22)] active:translate-y-0 active:shadow-[1px_1px_0_rgba(28,27,26,0.18)] disabled:cursor-not-allowed disabled:opacity-65 disabled:hover:translate-y-0"
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>Signing in…</span>
        </>
      ) : (
        <>
          <span>Continue with Google</span>
          <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
        </>
      )}
    </button>
  );
}

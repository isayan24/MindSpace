import { useEffect } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

const maxWidthClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

// Track active modal count to safely manage native Electron browser overlay visibility
let openDialogCount = 0;

export function Dialog({
  isOpen,
  onClose,
  children,
  maxWidth = 'md',
  className = '',
}: DialogProps) {
  useEffect(() => {
    if (!isOpen) return;

    openDialogCount++;
    if (openDialogCount === 1) {
      window.mindSpaceDesktop?.browser?.setVisible(false);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openDialogCount = Math.max(0, openDialogCount - 1);
      if (openDialogCount === 0) {
        window.mindSpaceDesktop?.browser?.setVisible(true);
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-modal)] p-4 backdrop-blur-[6px] animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`reg-plate w-full ${maxWidthClasses[maxWidth]} rounded-[var(--theme-radius-modal)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--theme-shadow-elevated)] animate-in zoom-in-95 duration-150 ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

interface DialogHeaderProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function DialogHeader({ icon, title, subtitle, onClose }: DialogHeaderProps) {
  return (
    <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
      <div className="flex items-center gap-2.5">
        {icon}
        <div>
          <h2 className="font-serif text-xl font-normal tracking-[-0.01em] text-[var(--text-primary)] leading-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] mt-1">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] hover:border-[var(--text-muted)] transition-colors cursor-pointer"
        title="Close dialog"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface DialogFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function DialogFooter({ children, className = '' }: DialogFooterProps) {
  return (
    <div className={`flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)] ${className}`}>
      {children}
    </div>
  );
}

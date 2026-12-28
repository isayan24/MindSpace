import type { ButtonHTMLAttributes } from 'react';
import { cn } from '#/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerOutline' | 'success' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--ms-primary)] text-[var(--ms-primary-foreground)] hover:bg-[var(--ms-primary-hover)] active:bg-[var(--ms-primary-active)]',
  secondary:
    'border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] text-[var(--ms-text-primary)] hover:bg-[var(--ms-bg-hover)]',
  danger: 'bg-[var(--ms-danger)] text-white hover:opacity-90',
  dangerOutline:
    'border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] text-[var(--ms-danger-text)] hover:opacity-90',
  success: 'bg-[var(--ms-success)] text-white hover:opacity-90',
  ghost:
    'text-[var(--ms-text-secondary)] hover:bg-[var(--ms-bg-hover)] hover:text-[var(--ms-text-primary)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-[12px] rounded-[var(--ms-radius-sm)]',
  md: 'h-9 px-3.5 text-[13px] rounded-[var(--ms-radius-md)]',
  lg: 'h-10 px-4 text-[14px] rounded-[var(--ms-radius-md)]',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
    />
  );
}

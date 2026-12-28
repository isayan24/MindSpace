import type { InputHTMLAttributes } from 'react';
import { cn } from '#/lib/cn';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'h-9 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 text-[13px] text-[var(--ms-text-primary)] placeholder:text-[var(--ms-text-muted)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]',
        className,
      )}
    />
  );
}

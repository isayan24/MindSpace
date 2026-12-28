import type { SelectHTMLAttributes } from 'react';
import { cn } from '#/lib/cn';

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        'h-9 rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 text-[13px] text-[var(--ms-text-primary)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]',
        className,
      )}
    />
  );
}

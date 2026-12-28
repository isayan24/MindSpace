import { cn } from '../../lib/utils';

interface MindSpaceLogoProps {
  size: number;
  className?: string;
}

export function MindSpaceLogo({ size, className }: MindSpaceLogoProps) {
  return (
    <span className={cn('inline-block', className)}>
      <img
        src="/mindspace-logo.svg"
        width={size}
        height={size}
        alt=""
        className="rounded-md bg-[#151114] [.light_&]:hidden"
      />
      <img
        src="/mindspace-logo-light.svg"
        width={size}
        height={size}
        alt=""
        className="hidden [.light_&]:block"
      />
    </span>
  );
}

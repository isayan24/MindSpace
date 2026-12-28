import type { LucideIcon } from 'lucide-react';
import {
  Folder,
  Sparkles,
  Code2,
  BookOpen,
  Briefcase,
  Flame,
  Globe,
  Layers,
  Terminal,
  Camera,
  Music,
  Heart,
  Star,
  Zap,
  Palette,
  Compass,
} from 'lucide-react';
import type { FolderColorId, FolderIconId } from '@mindspace/shared';
import { FOLDER_COLOR_IDS, FOLDER_ICON_IDS } from '@mindspace/shared';

export const FOLDER_ICON_MAP: Record<FolderIconId, LucideIcon> = {
  folder: Folder,
  sparkles: Sparkles,
  code: Code2,
  book: BookOpen,
  briefcase: Briefcase,
  flame: Flame,
  globe: Globe,
  layers: Layers,
  terminal: Terminal,
  camera: Camera,
  music: Music,
  heart: Heart,
  star: Star,
  zap: Zap,
  palette: Palette,
  compass: Compass,
};

export interface FolderColorStyle {
  label: string;
  swatch: string;
  text: string;
  bg: string;
  border: string;
}

export const FOLDER_COLOR_STYLES: Record<FolderColorId, FolderColorStyle> = {
  default: {
    label: 'Default',
    swatch: 'var(--container)',
    text: 'var(--container)',
    bg: 'var(--container-soft)',
    border: 'var(--border)',
  },
  cinnabar: {
    label: 'Cinnabar',
    swatch: '#e33529',
    text: '#e33529',
    bg: 'color-mix(in srgb, #e33529 12%, transparent)',
    border: 'color-mix(in srgb, #e33529 36%, transparent)',
  },
  cobalt: {
    label: 'Cobalt',
    swatch: '#2b52d9',
    text: '#3b66f5',
    bg: 'color-mix(in srgb, #3b66f5 12%, transparent)',
    border: 'color-mix(in srgb, #3b66f5 36%, transparent)',
  },
  emerald: {
    label: 'Emerald',
    swatch: '#1f9d60',
    text: '#1f9d60',
    bg: 'color-mix(in srgb, #1f9d60 12%, transparent)',
    border: 'color-mix(in srgb, #1f9d60 36%, transparent)',
  },
  amber: {
    label: 'Amber',
    swatch: '#d98200',
    text: '#d98200',
    bg: 'color-mix(in srgb, #d98200 13%, transparent)',
    border: 'color-mix(in srgb, #d98200 36%, transparent)',
  },
  violet: {
    label: 'Violet',
    swatch: '#8b5cf6',
    text: '#8b5cf6',
    bg: 'color-mix(in srgb, #8b5cf6 12%, transparent)',
    border: 'color-mix(in srgb, #8b5cf6 36%, transparent)',
  },
  pink: {
    label: 'Rose',
    swatch: '#e14d8c',
    text: '#e14d8c',
    bg: 'color-mix(in srgb, #e14d8c 12%, transparent)',
    border: 'color-mix(in srgb, #e14d8c 36%, transparent)',
  },
  slate: {
    label: 'Ink',
    swatch: 'var(--text-secondary)',
    text: 'var(--text-primary)',
    bg: 'var(--surface-well)',
    border: 'var(--border)',
  },
};

export function resolveFolderIcon(icon?: string | null): LucideIcon {
  if (icon && (FOLDER_ICON_IDS as readonly string[]).includes(icon)) {
    return FOLDER_ICON_MAP[icon as FolderIconId];
  }
  return Folder;
}

export function resolveFolderColor(color?: string | null): FolderColorStyle {
  if (color && (FOLDER_COLOR_IDS as readonly string[]).includes(color)) {
    return FOLDER_COLOR_STYLES[color as FolderColorId];
  }
  return FOLDER_COLOR_STYLES.default;
}

interface ContainerIconProps {
  icon?: string | null;
  color?: string | null;
  className?: string;
}

export function ContainerIcon({ icon, color, className = 'h-4 w-4' }: ContainerIconProps) {
  const IconComponent = resolveFolderIcon(icon);
  const colorStyle = resolveFolderColor(color);
  return <IconComponent className={className} style={{ color: colorStyle.text }} />;
}

interface ContainerIconBoxProps {
  icon?: string | null;
  color?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  xs: { box: 'h-5 w-5', icon: 'h-3 w-3' },
  sm: { box: 'h-7 w-7', icon: 'h-3.5 w-3.5' },
  md: { box: 'h-8 w-8', icon: 'h-4 w-4' },
  lg: { box: 'h-9 w-9', icon: 'h-4 w-4' },
};

export function ContainerIconBox({
  icon,
  color,
  size = 'md',
  className = '',
}: ContainerIconBoxProps) {
  const IconComponent = resolveFolderIcon(icon);
  const colorStyle = resolveFolderColor(color);
  const s = SIZE_CLASSES[size];

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-control border ${s.box} ${className}`}
      style={{
        backgroundColor: colorStyle.bg,
        borderColor: colorStyle.border,
        color: colorStyle.text,
      }}
    >
      <IconComponent className={s.icon} />
    </div>
  );
}

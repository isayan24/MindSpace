// ============================================================================
// MindSpace: Zen-Grade Theme & Atmosphere Engine
// ============================================================================

export type ThemeMode = 'dark' | 'light' | 'auto';
export type AtmosphereTint = 'off' | 'subtle' | 'rich';
export type PaletteType = 'solid' | 'gradient';
export type DesignSystemId = 'editorial' | 'folio' | 'jelly' | 'zine' | (string & {});

export interface DesignSystemDefinition {
  id: DesignSystemId;
  name: string;
  tagline: string;
  description: string;
  geometryLabel: string;
  typographyLabel: string;
  surfaceLabel: string;
  supportsMode: boolean;
  supportsCustomAccent: boolean;
  curatedPalette?: {
    label: string;
    lightSwatches: { name: string; hex: string }[];
    darkSwatches: { name: string; hex: string }[];
  };
  defaults: {
    mode: ThemeMode;
    paletteType: PaletteType;
    accentId: string;
    gradientId: string;
    tint: AtmosphereTint;
    grain: boolean;
  };
}

export const DESIGN_SYSTEMS: DesignSystemDefinition[] = [
  {
    id: 'editorial',
    name: 'Editorial',
    tagline: 'Architectural Drafting',
    description:
      'High-density drafting paper and charcoal surfaces with crisp zero-radius geometry, hairline borders, and serif-mono contrast.',
    geometryLabel: '0px sharp edges',
    typographyLabel: 'Instrument Serif · Geist · Mono',
    surfaceLabel: 'Flat hairline plates',
    supportsMode: true,
    supportsCustomAccent: true,
    defaults: {
      mode: 'dark',
      paletteType: 'solid',
      accentId: 'editorial-terracotta',
      gradientId: 'arc-neon',
      tint: 'off',
      grain: false,
    },
  },
  {
    id: 'folio',
    name: 'Folio',
    tagline: 'Tactile Paper & Mono',
    description:
      'Warm parchment and espresso sheets with JetBrains Mono typography, rounded tactile cards, crisp ink borders, and offset drop depth.',
    geometryLabel: '8–14px tactile',
    typographyLabel: 'JetBrains Mono',
    surfaceLabel: 'Floating sheet & offset drop',
    supportsMode: true,
    supportsCustomAccent: false,
    curatedPalette: {
      label: 'Curated Tactile Ink & Paper',
      lightSwatches: [
        { name: 'Parchment', hex: '#f4ebe0' },
        { name: 'Sheet', hex: '#f9f2e8' },
        { name: 'Sage', hex: '#cfe3b2' },
        { name: 'Violet', hex: '#e7ddf5' },
        { name: 'Ink', hex: '#1d1b18' },
      ],
      darkSwatches: [
        { name: 'Espresso', hex: '#211e1a' },
        { name: 'Sheet', hex: '#28241f' },
        { name: 'Moss', hex: '#3f4c2b' },
        { name: 'Plum', hex: '#493563' },
        { name: 'Cream Ink', hex: '#efe6d6' },
      ],
    },
    defaults: {
      mode: 'dark',
      paletteType: 'solid',
      accentId: 'zen-emerald',
      gradientId: 'northern-lights',
      tint: 'off',
      grain: false,
    },
  },
  {
    id: 'jelly',
    name: 'Jelly',
    tagline: 'Tactile Ink & Paper',
    description:
      'Neo-brutalist warm paper and matte charcoal surfaces with Inter display typography, 2px ink borders, and crisp hard-offset drop depth.',
    geometryLabel: '6–10px neo-brutal',
    typographyLabel: 'Inter · JetBrains Mono',
    surfaceLabel: '2px ink & hard offset',
    supportsMode: true,
    supportsCustomAccent: false,
    curatedPalette: {
      label: 'Curated Neo-Brutalist Ink & Paper',
      lightSwatches: [
        { name: 'Paper', hex: '#f4f0e8' },
        { name: 'Surface', hex: '#fffdf8' },
        { name: 'Yellow', hex: '#ffd84d' },
        { name: 'Blue', hex: '#4d6fff' },
        { name: 'Mint', hex: '#5ce1a3' },
        { name: 'Ink', hex: '#111111' },
      ],
      darkSwatches: [
        { name: 'Matte', hex: '#101010' },
        { name: 'Surface', hex: '#181818' },
        { name: 'Yellow', hex: '#ffd84d' },
        { name: 'Blue', hex: '#8ea2ff' },
        { name: 'Mint', hex: '#5ce1a3' },
        { name: 'Cream Ink', hex: '#f5f2ea' },
      ],
    },
    defaults: {
      mode: 'dark',
      paletteType: 'solid',
      accentId: 'linear-blue',
      gradientId: 'arc-neon',
      tint: 'off',
      grain: false,
    },
  },
  {
    id: 'zine',
    name: 'Zine',
    tagline: 'Print Paper & Cinnabar',
    description:
      'Warm archival paper and deep charcoal ink with condensed Anton display type, crisp 4–8px print surfaces, and high-voltage cinnabar accents.',
    geometryLabel: '4–8px print',
    typographyLabel: 'Anton · Geist · Mono',
    surfaceLabel: 'Warm paper & cinnabar ink',
    supportsMode: true,
    supportsCustomAccent: false,
    curatedPalette: {
      label: 'Curated Zine Ink & Paper',
      lightSwatches: [
        { name: 'Paper', hex: '#f3f3e9' },
        { name: 'Surface', hex: '#fafaf4' },
        { name: 'Cinnabar', hex: '#e33529' },
        { name: 'Cobalt', hex: '#2b52d9' },
        { name: 'Marigold', hex: '#f2a900' },
        { name: 'Ink', hex: '#1c1b1a' },
      ],
      darkSwatches: [
        { name: 'Charcoal', hex: '#141312' },
        { name: 'Sheet', hex: '#1c1b1a' },
        { name: 'Cinnabar', hex: '#ef4d42' },
        { name: 'Cobalt', hex: '#6b8cff' },
        { name: 'Marigold', hex: '#f5b82e' },
        { name: 'Cream Ink', hex: '#f3f3e9' },
      ],
    },
    defaults: {
      mode: 'dark',
      paletteType: 'solid',
      accentId: 'editorial-terracotta',
      gradientId: 'arc-neon',
      tint: 'off',
      grain: false,
    },
  },
];

export function getDesignSystemDefinition(id?: string | null): DesignSystemDefinition {
  return (
    DESIGN_SYSTEMS.find((ds) => ds.id === id) ??
    DESIGN_SYSTEMS.find((ds) => ds.id === 'zine') ??
    DESIGN_SYSTEMS[0]
  );
}

export interface ThemePreset {
  id: string;
  name: string;
  darkHex: string;
  lightHex: string;
}

export interface GradientPreset {
  id: string;
  name: string;
  fromHexDark: string;
  toHexDark: string;
  fromHexLight: string;
  toHexLight: string;
  angle?: number;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'editorial-terracotta',
    name: 'Editorial Terracotta',
    darkHex: '#f08a59',
    lightHex: '#bf4520',
  },
  {
    id: 'linear-blue',
    name: 'Linear Blue',
    darkHex: '#2F81F7',
    lightHex: '#0969DA',
  },
  {
    id: 'arc-cyan',
    name: 'Electric Cyan',
    darkHex: '#06B6D4',
    lightHex: '#0891B2',
  },
  {
    id: 'zen-emerald',
    name: 'Zen Emerald',
    darkHex: '#10B981',
    lightHex: '#059669',
  },
  {
    id: 'linear-indigo',
    name: 'Linear Indigo',
    darkHex: '#6366F1',
    lightHex: '#4F46E5',
  },
  {
    id: 'amethyst-violet',
    name: 'Amethyst Violet',
    darkHex: '#8B5CF6',
    lightHex: '#7C3AED',
  },
  {
    id: 'sunset-amber',
    name: 'Sunset Amber',
    darkHex: '#F59E0B',
    lightHex: '#D97706',
  },
  {
    id: 'ruby-rose',
    name: 'Ruby Rose',
    darkHex: '#F43F5E',
    lightHex: '#E11D48',
  },
  {
    id: 'zinc-mono',
    name: 'Monochrome',
    darkHex: '#94A3B8',
    lightHex: '#475569',
  },
];

export const GRADIENT_PRESETS: GradientPreset[] = [
  {
    id: 'arc-neon',
    name: 'Arc Neon',
    fromHexDark: '#06B6D4',
    toHexDark: '#8B5CF6',
    fromHexLight: '#0891B2',
    toHexLight: '#7C3AED',
    angle: 135,
  },
  {
    id: 'northern-lights',
    name: 'Northern Lights',
    fromHexDark: '#10B981',
    toHexDark: '#06B6D4',
    fromHexLight: '#059669',
    toHexLight: '#0891B2',
    angle: 135,
  },
  {
    id: 'sunset-boulevard',
    name: 'Sunset Boulevard',
    fromHexDark: '#F43F5E',
    toHexDark: '#F59E0B',
    fromHexLight: '#E11D48',
    toHexLight: '#D97706',
    angle: 135,
  },
  {
    id: 'deep-space',
    name: 'Deep Space',
    fromHexDark: '#6366F1',
    toHexDark: '#A855F7',
    fromHexLight: '#4F46E5',
    toHexLight: '#9333EA',
    angle: 135,
  },
  {
    id: 'cosmic-fusion',
    name: 'Cosmic Fusion',
    fromHexDark: '#EC4899',
    toHexDark: '#3B82F6',
    fromHexLight: '#DB2777',
    toHexLight: '#2563EB',
    angle: 135,
  },
  {
    id: 'emerald-lime',
    name: 'Emerald Lime',
    fromHexDark: '#14B8A6',
    toHexDark: '#84CC16',
    fromHexLight: '#0D9488',
    toHexLight: '#65A30D',
    angle: 135,
  },
  {
    id: 'hyper-orange',
    name: 'Hyper Orange',
    fromHexDark: '#EF4444',
    toHexDark: '#EAB308',
    fromHexLight: '#DC2626',
    toHexLight: '#CA8A04',
    angle: 135,
  },
  {
    id: 'monochrome-metal',
    name: 'Monochrome Metal',
    fromHexDark: '#94A3B8',
    toHexDark: '#475569',
    fromHexLight: '#64748B',
    toHexLight: '#334155',
    angle: 135,
  },
];

export interface CustomGradientState {
  fromHex: string;
  toHex: string;
  angle: number;
}

export interface ThemeState {
  designSystem: DesignSystemId;
  mode: ThemeMode;
  paletteType: PaletteType;
  accentId: string;
  customHex?: string;
  gradientId: string;
  customGradient?: CustomGradientState;
  tint: AtmosphereTint;
  grain: boolean;
}

export const DEFAULT_THEME_STATE: ThemeState = {
  designSystem: 'zine',
  mode: 'dark',
  paletteType: 'solid',
  accentId: 'editorial-terracotta',
  gradientId: 'arc-neon',
  tint: 'off',
  grain: false,
};

// ----------------------------------------------------------------------------
// Color Conversion Helpers
// ----------------------------------------------------------------------------

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.substring(0, 2), 16),
      g: parseInt(clean.substring(2, 4), 16),
      b: parseInt(clean.substring(4, 6), 16),
    };
  }
  return null;
}

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { h: 214, s: 90, l: 58 };

  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// ----------------------------------------------------------------------------
// Theme Storage & Retrieval
// ----------------------------------------------------------------------------

import { readStorageWithLegacy } from './storage';

const STORAGE_KEY_DESIGN_SYSTEM = 'mindspace:design_system';
const STORAGE_KEY_MODE = 'theme';
const STORAGE_KEY_PALETTE_TYPE = 'mindspace:palette_type';
const STORAGE_KEY_ACCENT = 'mindspace:theme_accent';
const STORAGE_KEY_CUSTOM_HEX = 'mindspace:theme_custom_hex';
const STORAGE_KEY_GRADIENT_ID = 'mindspace:gradient_id';
const STORAGE_KEY_CUSTOM_GRAD_FROM = 'mindspace:custom_gradient_from';
const STORAGE_KEY_CUSTOM_GRAD_TO = 'mindspace:custom_gradient_to';
const STORAGE_KEY_CUSTOM_GRAD_ANGLE = 'mindspace:custom_gradient_angle';
const STORAGE_KEY_TINT = 'mindspace:theme_tint';
const STORAGE_KEY_GRAIN = 'mindspace:theme_grain';

export function normalizeThemeState(partial?: Partial<ThemeState> | null): ThemeState {
  const ds = getDesignSystemDefinition(partial?.designSystem);
  const requestedMode: ThemeMode =
    partial?.mode === 'light' || partial?.mode === 'dark' || partial?.mode === 'auto'
      ? partial.mode
      : ds.defaults.mode;
  const mode: ThemeMode = ds.supportsMode ? requestedMode : ds.defaults.mode;
  const paletteType: PaletteType =
    partial?.paletteType === 'gradient' ? 'gradient' : ds.defaults.paletteType;
  const accentId =
    typeof partial?.accentId === 'string' && partial.accentId.trim()
      ? partial.accentId.trim()
      : ds.defaults.accentId;
  const customHex =
    typeof partial?.customHex === 'string' && /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(partial.customHex)
      ? partial.customHex
      : undefined;
  const gradientId =
    typeof partial?.gradientId === 'string' && partial.gradientId.trim()
      ? partial.gradientId.trim()
      : ds.defaults.gradientId;
  const customGradient =
    partial?.customGradient &&
    typeof partial.customGradient.fromHex === 'string' &&
    typeof partial.customGradient.toHex === 'string'
      ? {
          fromHex: partial.customGradient.fromHex,
          toHex: partial.customGradient.toHex,
          angle: Number.isFinite(partial.customGradient.angle)
            ? Number(partial.customGradient.angle)
            : 135,
        }
      : undefined;
  const tint: AtmosphereTint =
    partial?.tint === 'off' || partial?.tint === 'subtle' || partial?.tint === 'rich'
      ? partial.tint
      : ds.defaults.tint;
  const grain = typeof partial?.grain === 'boolean' ? partial.grain : ds.defaults.grain;

  return {
    designSystem: ds.id,
    mode,
    paletteType,
    accentId,
    customHex,
    gradientId,
    customGradient,
    tint,
    grain,
  };
}

export function getStoredTheme(): ThemeState {
  if (typeof window === 'undefined') {
    return DEFAULT_THEME_STATE;
  }

  try {
    const storedDesignSystem = readStorageWithLegacy(STORAGE_KEY_DESIGN_SYSTEM, 'secondbrain:design_system');
    const storedMode = window.localStorage.getItem(STORAGE_KEY_MODE) as ThemeMode | null;
    const storedPaletteType = readStorageWithLegacy(STORAGE_KEY_PALETTE_TYPE, 'secondbrain:palette_type') as PaletteType | null;
    const storedAccent = readStorageWithLegacy(STORAGE_KEY_ACCENT, 'secondbrain:theme_accent');
    const customHex = readStorageWithLegacy(STORAGE_KEY_CUSTOM_HEX, 'secondbrain:theme_custom_hex') || undefined;
    const storedGradientId = readStorageWithLegacy(STORAGE_KEY_GRADIENT_ID, 'secondbrain:gradient_id') || 'arc-neon';

    const customGradFrom = readStorageWithLegacy(STORAGE_KEY_CUSTOM_GRAD_FROM, 'secondbrain:custom_gradient_from');
    const customGradTo = readStorageWithLegacy(STORAGE_KEY_CUSTOM_GRAD_TO, 'secondbrain:custom_gradient_to');
    const customGradAngle = parseInt(readStorageWithLegacy(STORAGE_KEY_CUSTOM_GRAD_ANGLE, 'secondbrain:custom_gradient_angle') || '135', 10);

    const customGradient: CustomGradientState | undefined =
      customGradFrom && customGradTo
        ? {
            fromHex: customGradFrom,
            toHex: customGradTo,
            angle: isNaN(customGradAngle) ? 135 : customGradAngle,
          }
        : undefined;

    const storedTint = readStorageWithLegacy(STORAGE_KEY_TINT, 'secondbrain:theme_tint') as AtmosphereTint | null;
    const storedGrain = readStorageWithLegacy(STORAGE_KEY_GRAIN, 'secondbrain:theme_grain');

    return normalizeThemeState({
      designSystem: storedDesignSystem || DEFAULT_THEME_STATE.designSystem,
      mode: storedMode || DEFAULT_THEME_STATE.mode,
      paletteType: storedPaletteType || DEFAULT_THEME_STATE.paletteType,
      accentId: storedAccent || DEFAULT_THEME_STATE.accentId,
      customHex,
      gradientId: storedGradientId,
      customGradient,
      tint: storedTint || DEFAULT_THEME_STATE.tint,
      grain: storedGrain !== null ? storedGrain === 'true' : DEFAULT_THEME_STATE.grain,
    });
  } catch {
    return DEFAULT_THEME_STATE;
  }
}

export function saveStoredTheme(state: ThemeState): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(STORAGE_KEY_DESIGN_SYSTEM, getDesignSystemDefinition(state.designSystem).id);
    window.localStorage.setItem(STORAGE_KEY_MODE, state.mode);
    window.localStorage.setItem(STORAGE_KEY_PALETTE_TYPE, state.paletteType);
    window.localStorage.setItem(STORAGE_KEY_ACCENT, state.accentId);
    if (state.customHex) {
      window.localStorage.setItem(STORAGE_KEY_CUSTOM_HEX, state.customHex);
    } else {
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_HEX);
    }

    window.localStorage.setItem(STORAGE_KEY_GRADIENT_ID, state.gradientId);
    if (state.customGradient) {
      window.localStorage.setItem(STORAGE_KEY_CUSTOM_GRAD_FROM, state.customGradient.fromHex);
      window.localStorage.setItem(STORAGE_KEY_CUSTOM_GRAD_TO, state.customGradient.toHex);
      window.localStorage.setItem(STORAGE_KEY_CUSTOM_GRAD_ANGLE, String(state.customGradient.angle));
    } else {
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_GRAD_FROM);
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_GRAD_TO);
      window.localStorage.removeItem(STORAGE_KEY_CUSTOM_GRAD_ANGLE);
    }

    window.localStorage.setItem(STORAGE_KEY_TINT, state.tint);
    window.localStorage.setItem(STORAGE_KEY_GRAIN, String(state.grain));
  } catch (err) {
    console.error('Failed to save theme state to localStorage:', err);
  }
}

// ----------------------------------------------------------------------------
// Dynamic CSS Variable Application
// ----------------------------------------------------------------------------

export function resolveActiveAccentHex(state: ThemeState, isDark: boolean): string {
  if (state.accentId === 'custom' && state.customHex) {
    return state.customHex;
  }

  const preset = THEME_PRESETS.find((p) => p.id === state.accentId) || THEME_PRESETS[0];
  return isDark ? preset.darkHex : preset.lightHex;
}

export function resolveActiveGradient(
  state: ThemeState,
  isDark: boolean
): { fromHex: string; toHex: string; angle: number } {
  if (state.gradientId === 'custom' && state.customGradient) {
    return {
      fromHex: state.customGradient.fromHex,
      toHex: state.customGradient.toHex,
      angle: state.customGradient.angle || 135,
    };
  }

  const preset =
    GRADIENT_PRESETS.find((p) => p.id === state.gradientId) || GRADIENT_PRESETS[0];

  return {
    fromHex: isDark ? preset.fromHexDark : preset.fromHexLight,
    toHex: isDark ? preset.toHexDark : preset.toHexLight,
    angle: preset.angle || 135,
  };
}

/** Compute accessible foreground ink (#0b0b0b or #ffffff) for an accent hex. */
export function resolveOnAccentHex(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#ffffff';
  // Relative luminance (sRGB)
  const [rs, gs, bs] = [rgb.r, rgb.g, rgb.b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  return luminance > 0.32 ? '#0b0b0b' : '#ffffff';
}

const INLINE_THEME_OVERRIDE_PROPS = [
  '--primary',
  '--primary-hover',
  '--on-primary',
  '--primary-soft',
  '--primary-border',
  '--accent',
  '--gradient-from',
  '--gradient-to',
  '--primary-gradient',
  '--background',
  '--surface',
  '--surface-subtle',
  '--surface-hover',
] as const;

export function clearInlineThemeOverrides(root: HTMLElement): void {
  for (const prop of INLINE_THEME_OVERRIDE_PROPS) {
    root.style.removeProperty(prop);
  }
}

export function applyThemeToDocument(state: ThemeState): void {
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  const designSystem = getDesignSystemDefinition(state.designSystem);
  const effectiveMode = designSystem.supportsMode ? state.mode : designSystem.defaults.mode;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolvedMode = effectiveMode === 'auto' ? (prefersDark ? 'dark' : 'light') : effectiveMode;
  const isDark = resolvedMode === 'dark';

  // 1. Set Design System, Class & Mode Attribute
  root.setAttribute('data-design-system', designSystem.id);
  root.classList.remove('light', 'dark');
  root.classList.add(resolvedMode);

  if (effectiveMode === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', effectiveMode);
  }

  root.style.colorScheme = resolvedMode;
  const favicon = document.getElementById('mindspace-favicon');
  const faviconHref = isDark ? '/mindspace-logo.svg' : '/mindspace-logo-light.svg';
  if (favicon && favicon.getAttribute('href') !== faviconHref) {
    favicon.setAttribute('href', faviconHref);
  }
  window.mindSpaceDesktop?.setWindowTheme?.(resolvedMode);

  // 2. Grain & Palette state
  if (state.grain) {
    root.setAttribute('data-grain', 'true');
  } else {
    root.removeAttribute('data-grain');
  }

  // Locked-palette design systems (e.g., Folio) use CSS variables directly
  if (!designSystem.supportsCustomAccent) {
    root.removeAttribute('data-palette');
    clearInlineThemeOverrides(root);
    return;
  }

  root.setAttribute('data-palette', state.paletteType);

  // 3. Resolve Accent / Gradient variables
  const isGradient = state.paletteType === 'gradient';

  if (!isGradient) {
    // Solid Mode
    const accentHex = resolveActiveAccentHex(state, isDark);
    const rgb = hexToRgb(accentHex) || { r: 47, g: 129, b: 247 };
    const hsl = hexToHsl(accentHex);

    const hoverHex = isDark
      ? hslToHex(hsl.h, Math.min(100, hsl.s + 5), Math.min(90, hsl.l + 8))
      : hslToHex(hsl.h, Math.min(100, hsl.s + 5), Math.max(20, hsl.l - 8));

    root.style.setProperty('--primary', accentHex);
    root.style.setProperty('--primary-hover', hoverHex);
    root.style.setProperty('--on-primary', resolveOnAccentHex(accentHex));
    root.style.setProperty('--primary-soft', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.12)`);
    root.style.setProperty('--primary-border', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.42)`);
    root.style.setProperty('--accent', accentHex);

    root.style.setProperty('--gradient-from', accentHex);
    root.style.setProperty('--gradient-to', accentHex);
    root.style.setProperty('--primary-gradient', accentHex);

    // Zen Atmosphere Background Tinting (Solid)
    if (state.tint === 'off' || state.accentId === 'zinc-mono') {
      root.style.removeProperty('--background');
      root.style.removeProperty('--surface');
      root.style.removeProperty('--surface-subtle');
      root.style.removeProperty('--surface-hover');
    } else {
      const isSubtle = state.tint === 'subtle';

      if (isDark) {
        const sat = isSubtle ? 18 : 30;
        root.style.setProperty('--background', `hsl(${hsl.h}, ${sat}%, 4.5%)`);
        root.style.setProperty('--surface', `hsl(${hsl.h}, ${Math.max(10, sat - 2)}%, 6.8%)`);
        root.style.setProperty('--surface-subtle', `hsl(${hsl.h}, ${Math.max(8, sat - 4)}%, 10.8%)`);
        root.style.setProperty('--surface-hover', `hsl(${hsl.h}, ${Math.max(8, sat - 4)}%, 14.8%)`);
      } else {
        const sat = isSubtle ? 20 : 35;
        root.style.setProperty('--background', `hsl(${hsl.h}, ${sat}%, 98.2%)`);
        root.style.setProperty('--surface', '#FFFFFF');
        root.style.setProperty('--surface-subtle', `hsl(${hsl.h}, ${Math.max(10, sat - 5)}%, 95.5%)`);
        root.style.setProperty('--surface-hover', `hsl(${hsl.h}, ${Math.max(10, sat - 5)}%, 92.5%)`);
      }
    }
  } else {
    // Gradient Mode
    const grad = resolveActiveGradient(state, isDark);
    const gradAngle = grad.angle || 135;
    const gradientCss = `linear-gradient(${gradAngle}deg, ${grad.fromHex}, ${grad.toHex})`;

    const rgbFrom = hexToRgb(grad.fromHex) || { r: 6, g: 182, b: 212 };
    const hslFrom = hexToHsl(grad.fromHex);
    const hslTo = hexToHsl(grad.toHex);

    root.style.setProperty('--primary', grad.fromHex);
    root.style.setProperty('--primary-hover', grad.toHex);
    root.style.setProperty('--on-primary', resolveOnAccentHex(grad.fromHex));
    root.style.setProperty('--primary-soft', `rgba(${rgbFrom.r}, ${rgbFrom.g}, ${rgbFrom.b}, 0.14)`);
    root.style.setProperty('--primary-border', `rgba(${rgbFrom.r}, ${rgbFrom.g}, ${rgbFrom.b}, 0.42)`);
    root.style.setProperty('--accent', grad.fromHex);

    root.style.setProperty('--gradient-from', grad.fromHex);
    root.style.setProperty('--gradient-to', grad.toHex);
    root.style.setProperty('--primary-gradient', gradientCss);

    // Zen Atmosphere Background Wash (Dual-Hue Gradient)
    if (state.tint === 'off' || state.gradientId === 'monochrome-metal') {
      root.style.removeProperty('--background');
      root.style.removeProperty('--surface');
      root.style.removeProperty('--surface-subtle');
      root.style.removeProperty('--surface-hover');
    } else {
      const isSubtle = state.tint === 'subtle';

      if (isDark) {
        const sat = isSubtle ? 18 : 32;
        root.style.setProperty(
          '--background',
          `linear-gradient(${gradAngle}deg, hsl(${hslFrom.h}, ${sat}%, 4.8%), hsl(${hslTo.h}, ${sat}%, 3.8%))`
        );
        root.style.setProperty(
          '--surface',
          `hsl(${hslFrom.h}, ${Math.max(8, sat - 4)}%, 6.8%)`
        );
        root.style.setProperty(
          '--surface-subtle',
          `hsl(${hslFrom.h}, ${Math.max(6, sat - 6)}%, 10.8%)`
        );
        root.style.setProperty(
          '--surface-hover',
          `hsl(${hslFrom.h}, ${Math.max(6, sat - 6)}%, 14.8%)`
        );
      } else {
        const sat = isSubtle ? 20 : 35;
        root.style.setProperty(
          '--background',
          `linear-gradient(${gradAngle}deg, hsl(${hslFrom.h}, ${sat}%, 98.2%), hsl(${hslTo.h}, ${sat}%, 96.2%))`
        );
        root.style.setProperty('--surface', '#FFFFFF');
        root.style.setProperty(
          '--surface-subtle',
          `hsl(${hslFrom.h}, ${Math.max(10, sat - 5)}%, 95.5%)`
        );
        root.style.setProperty(
          '--surface-hover',
          `hsl(${hslFrom.h}, ${Math.max(10, sat - 5)}%, 92.5%)`
        );
      }
    }
  }
}

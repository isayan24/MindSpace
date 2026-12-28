import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DESIGN_SYSTEMS,
  DEFAULT_THEME_STATE,
  applyThemeToDocument,
  getDesignSystemDefinition,
  normalizeThemeState,
  resolveActiveAccentHex,
  resolveOnAccentHex,
} from './theme';
import { resolveSettingsTab } from '../features/settings/settings-registry';

describe('Design System & Theme Registry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers editorial, folio, jelly, and zine design systems with zine as default', () => {
    expect(DESIGN_SYSTEMS.map((ds) => ds.id)).toContain('editorial');
    expect(DESIGN_SYSTEMS.map((ds) => ds.id)).toContain('folio');
    expect(DESIGN_SYSTEMS.map((ds) => ds.id)).toContain('jelly');
    expect(DESIGN_SYSTEMS.map((ds) => ds.id)).toContain('zine');
    expect(getDesignSystemDefinition('editorial').id).toBe('editorial');
    expect(getDesignSystemDefinition('folio').supportsCustomAccent).toBe(false);
    expect(getDesignSystemDefinition('jelly').supportsCustomAccent).toBe(false);
    expect(getDesignSystemDefinition('zine').supportsCustomAccent).toBe(false);
    expect(getDesignSystemDefinition('zine').supportsMode).toBe(true);
    expect(getDesignSystemDefinition('unknown-system').id).toBe('zine');
  });

  it('normalizes partial and invalid theme payloads safely', () => {
    const normalized = normalizeThemeState({
      designSystem: 'nonexistent',
      mode: 'light',
      paletteType: 'gradient',
      accentId: 'linear-blue',
      customHex: 'not-a-hex',
      tint: 'rich',
      grain: false,
    });

    expect(normalized.designSystem).toBe('zine');
    expect(normalized.mode).toBe('light');
    expect(normalized.paletteType).toBe('gradient');
    expect(normalized.accentId).toBe('linear-blue');
    expect(normalized.customHex).toBeUndefined();
    expect(normalized.tint).toBe('rich');
    expect(normalized.grain).toBe(false);
  });

  it('preserves folio and jelly designSystems when normalizing valid payloads', () => {
    const folioNormalized = normalizeThemeState({
      designSystem: 'folio',
      mode: 'light',
      grain: true,
    });
    expect(folioNormalized.designSystem).toBe('folio');
    expect(folioNormalized.mode).toBe('light');
    expect(folioNormalized.grain).toBe(true);

    const jellyNormalized = normalizeThemeState({
      designSystem: 'jelly',
      mode: 'dark',
    });
    expect(jellyNormalized.designSystem).toBe('jelly');
    expect(jellyNormalized.mode).toBe('dark');
    expect(jellyNormalized.grain).toBe(false);
  });

  it('clears inline custom accent/background overrides when switching to locked-palette systems (folio/jelly)', () => {
    const attrs = new Map<string, string>();
    const styleProps = new Map<string, string>();
    const classes = new Set<string>();

    const rootStub = {
      setAttribute: (k: string, v: string) => attrs.set(k, v),
      removeAttribute: (k: string) => attrs.delete(k),
      classList: {
        add: (c: string) => classes.add(c),
        remove: (...cs: string[]) => cs.forEach((c) => classes.delete(c)),
      },
      style: {
        colorScheme: '',
        setProperty: (k: string, v: string) => styleProps.set(k, v),
        removeProperty: (k: string) => styleProps.delete(k),
      },
    };

    vi.stubGlobal('document', {
      documentElement: rootStub,
      getElementById: () => null,
    });
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
    });

    // Apply Editorial with rich tint + custom accent first
    applyThemeToDocument({
      ...DEFAULT_THEME_STATE,
      designSystem: 'editorial',
      mode: 'dark',
      accentId: 'linear-blue',
      tint: 'rich',
    });
    expect(attrs.get('data-design-system')).toBe('editorial');
    expect(styleProps.get('--primary')).toBe('#2F81F7');
    expect(styleProps.has('--background')).toBe(true);

    // Switch to Folio -> inline accent/background overrides must be cleared
    applyThemeToDocument({
      ...DEFAULT_THEME_STATE,
      designSystem: 'folio',
      mode: 'light',
      accentId: 'linear-blue',
      tint: 'rich',
    });
    expect(attrs.get('data-design-system')).toBe('folio');
    expect(attrs.get('data-theme')).toBe('light');
    expect(attrs.has('data-palette')).toBe(false);
    expect(styleProps.has('--primary')).toBe(false);
    expect(styleProps.has('--background')).toBe(false);

    // Re-apply Editorial overrides, then switch to Jelly -> overrides must be cleared too
    applyThemeToDocument({
      ...DEFAULT_THEME_STATE,
      designSystem: 'editorial',
      mode: 'dark',
      accentId: 'linear-blue',
      tint: 'rich',
    });
    expect(styleProps.get('--primary')).toBe('#2F81F7');

    applyThemeToDocument({
      ...DEFAULT_THEME_STATE,
      designSystem: 'jelly',
      mode: 'dark',
      accentId: 'linear-blue',
      tint: 'rich',
    });
    expect(attrs.get('data-design-system')).toBe('jelly');
    expect(attrs.get('data-theme')).toBe('dark');
    expect(attrs.has('data-palette')).toBe(false);
    expect(styleProps.has('--primary')).toBe(false);
    expect(styleProps.has('--background')).toBe(false);

    // Switch to Zine -> supports both light and dark modes while clearing custom overrides
    applyThemeToDocument({
      ...DEFAULT_THEME_STATE,
      designSystem: 'zine',
      mode: 'dark',
      accentId: 'linear-blue',
      tint: 'rich',
    });
    expect(attrs.get('data-design-system')).toBe('zine');
    expect(attrs.get('data-theme')).toBe('dark');
    expect(classes.has('dark')).toBe(true);
    expect(classes.has('light')).toBe(false);
    expect(rootStub.style.colorScheme).toBe('dark');
    expect(attrs.has('data-palette')).toBe(false);
    expect(styleProps.has('--primary')).toBe(false);
    expect(styleProps.has('--background')).toBe(false);
  });

  it('preserves light and dark modes when normalizing zine design system', () => {
    const zineDark = normalizeThemeState({
      designSystem: 'zine',
      mode: 'dark',
    });
    expect(zineDark.designSystem).toBe('zine');
    expect(zineDark.mode).toBe('dark');
    expect(zineDark.grain).toBe(false);

    const zineLight = normalizeThemeState({
      designSystem: 'zine',
      mode: 'light',
      grain: false,
    });
    expect(zineLight.mode).toBe('light');
    expect(zineLight.grain).toBe(false);
  });

  it('resolves valid custom hex accents and contrast-safe foreground ink', () => {
    const hex = resolveActiveAccentHex(
      { ...DEFAULT_THEME_STATE, accentId: 'custom', customHex: '#f08a59' },
      true,
    );
    expect(hex).toBe('#f08a59');
    expect(resolveOnAccentHex('#ffffff')).toBe('#0b0b0b');
    expect(resolveOnAccentHex('#111111')).toBe('#ffffff');
  });
});

describe('Settings Tab Resolution', () => {
  it('defaults unknown tabs to profile and preserves valid tabs', () => {
    expect(resolveSettingsTab('appearance')).toBe('appearance');
    expect(resolveSettingsTab('profile')).toBe('profile');
    expect(resolveSettingsTab('other')).toBe('profile');
    expect(resolveSettingsTab(undefined)).toBe('profile');
  });
});

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  type ThemeState,
  type ThemeMode,
  type AtmosphereTint,
  type PaletteType,
  type CustomGradientState,
  type DesignSystemId,
  getStoredTheme,
  saveStoredTheme,
  applyThemeToDocument,
  normalizeThemeState,
  getDesignSystemDefinition,
} from '../lib/theme';
import { usersApi } from '../lib/users-api';

const THEME_CHANGE_EVENT = 'mindspace:theme-change';
const STORAGE_KEY_PENDING_SYNC = 'mindspace:prefs_pending_sync';
const THEME_STORAGE_KEYS = new Set([
  'theme',
  'mindspace:design_system',
  'mindspace:palette_type',
  'mindspace:theme_accent',
  'mindspace:theme_custom_hex',
  'mindspace:gradient_id',
  'mindspace:custom_gradient_from',
  'mindspace:custom_gradient_to',
  'mindspace:custom_gradient_angle',
  'mindspace:theme_tint',
  'mindspace:theme_grain',
  'secondbrain:design_system',
  'secondbrain:palette_type',
  'secondbrain:theme_accent',
  'secondbrain:theme_custom_hex',
  'secondbrain:gradient_id',
  'secondbrain:custom_gradient_from',
  'secondbrain:custom_gradient_to',
  'secondbrain:custom_gradient_angle',
  'secondbrain:theme_tint',
  'secondbrain:theme_grain',
]);

function areThemeStatesEqual(a: ThemeState, b: ThemeState): boolean {
  return JSON.stringify(toPreferencesPayload(a)) === JSON.stringify(toPreferencesPayload(b));
}

interface ThemeChangeDetail {
  source?: 'user' | 'sync';
  theme?: ThemeState;
}

function toPreferencesPayload(state: ThemeState) {
  return {
    designSystem: state.designSystem,
    mode: state.mode,
    paletteType: state.paletteType,
    accentId: state.accentId,
    customHex: state.customHex ?? null,
    gradientId: state.gradientId,
    customGradient: state.customGradient ?? null,
    tint: state.tint,
    grain: state.grain,
  };
}

function markPendingSync(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      window.localStorage.setItem(STORAGE_KEY_PENDING_SYNC, 'true');
    } else {
      window.localStorage.removeItem(STORAGE_KEY_PENDING_SYNC);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function hasPendingSync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY_PENDING_SYNC) === 'true';
  } catch {
    return false;
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeState>(() => getStoredTheme());
  const themeRef = useRef<ThemeState>(theme);
  themeRef.current = theme;

  // Apply theme whenever it changes
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Subscribe once to system preference & cross-component/tab changes
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      if (themeRef.current.mode === 'auto') {
        applyThemeToDocument(themeRef.current);
      }
    };

    const handleCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<ThemeChangeDetail>).detail;
      const latest = detail?.theme ? normalizeThemeState(detail.theme) : getStoredTheme();
      if (areThemeStatesEqual(themeRef.current, latest)) {
        return;
      }
      themeRef.current = latest;
      setTheme(latest);
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== null && !THEME_STORAGE_KEYS.has(event.key)) {
        return;
      }
      const latest = getStoredTheme();
      if (areThemeStatesEqual(themeRef.current, latest)) {
        return;
      }
      themeRef.current = latest;
      setTheme(latest);
    };

    media.addEventListener('change', handleSystemChange);
    window.addEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      media.removeEventListener('change', handleSystemChange);
      window.removeEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener('storage', handleStorageEvent);
    };
  }, []);

  const updateTheme = useCallback((partial: Partial<ThemeState>) => {
    const next = normalizeThemeState({ ...themeRef.current, ...partial });
    themeRef.current = next;
    saveStoredTheme(next);
    markPendingSync(true);
    setTheme(next);
    window.dispatchEvent(
      new CustomEvent<ThemeChangeDetail>(THEME_CHANGE_EVENT, {
        detail: { source: 'user', theme: next },
      }),
    );
  }, []);

  const setDesignSystem = useCallback(
    (designSystem: DesignSystemId, applySystemDefaults = false) => {
      const def = getDesignSystemDefinition(designSystem);
      if (applySystemDefaults) {
        updateTheme({
          designSystem: def.id,
          ...def.defaults,
        });
      } else {
        updateTheme({ designSystem: def.id });
      }
    },
    [updateTheme],
  );

  const setMode = useCallback(
    (mode: ThemeMode) => {
      updateTheme({ mode });
    },
    [updateTheme],
  );

  const setPaletteType = useCallback(
    (paletteType: PaletteType) => {
      updateTheme({ paletteType });
    },
    [updateTheme],
  );

  const setAccent = useCallback(
    (accentId: string, customHex?: string) => {
      updateTheme({ accentId, customHex });
    },
    [updateTheme],
  );

  const setGradient = useCallback(
    (gradientId: string, customGradient?: CustomGradientState) => {
      updateTheme({ gradientId, customGradient });
    },
    [updateTheme],
  );

  const setTint = useCallback(
    (tint: AtmosphereTint) => {
      updateTheme({ tint });
    },
    [updateTheme],
  );

  const setGrain = useCallback(
    (grain: boolean) => {
      updateTheme({ grain });
    },
    [updateTheme],
  );

  const resetToDefault = useCallback(() => {
    setDesignSystem(theme.designSystem, true);
  }, [setDesignSystem, theme.designSystem]);

  const activeSystem = getDesignSystemDefinition(theme.designSystem);
  const supportsMode = activeSystem.supportsMode;

  // Resolved dark state for UI toggles
  const isDark =
    supportsMode && typeof window !== 'undefined'
      ? theme.mode === 'dark' ||
        (theme.mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      : false;

  return {
    theme,
    isDark,
    supportsMode,
    updateTheme,
    setDesignSystem,
    setMode,
    setPaletteType,
    setAccent,
    setGradient,
    setTint,
    setGrain,
    resetToDefault,
  };
}

/**
 * Mount once inside authenticated shell to synchronize theme preferences
 * between localStorage and the user's cloud profile without duplicating requests.
 */
export function useThemeCloudSync(enabled: boolean) {
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    const pushLocalPreferences = async () => {
      const local = getStoredTheme();
      const snapshot = JSON.stringify(toPreferencesPayload(local));
      try {
        await usersApi.updatePreferences(toPreferencesPayload(local));
        // Only clear pending flag if local storage still matches what we just uploaded
        if (!cancelled && JSON.stringify(toPreferencesPayload(getStoredTheme())) === snapshot) {
          markPendingSync(false);
        }
      } catch {
        // Offline or transient network error; keep pending flag for next sync
      }
    };

    const hydrateFromServer = async () => {
      if (hasPendingSync()) {
        await pushLocalPreferences();
        return;
      }

      try {
        const serverPrefs = await usersApi.getPreferences();
        // Re-check pending flag after network round-trip so user changes made mid-fetch aren't overwritten
        if (cancelled || hasPendingSync()) return;

        const normalized = normalizeThemeState({
          designSystem: serverPrefs.designSystem,
          mode: serverPrefs.mode,
          paletteType: serverPrefs.paletteType,
          accentId: serverPrefs.accentId,
          customHex: serverPrefs.customHex ?? undefined,
          gradientId: serverPrefs.gradientId,
          customGradient: serverPrefs.customGradient ?? undefined,
          tint: serverPrefs.tint,
          grain: serverPrefs.grain,
        });

        saveStoredTheme(normalized);
        applyThemeToDocument(normalized);
        window.dispatchEvent(
          new CustomEvent<ThemeChangeDetail>(THEME_CHANGE_EVENT, {
            detail: { source: 'sync', theme: normalized },
          }),
        );
      } catch {
        // Offline or unauthenticated fallback: keep local preferences
      }
    };

    hydrateFromServer();

    const handleThemeChange = (event: Event) => {
      const detail = (event as CustomEvent<ThemeChangeDetail>).detail;
      if (detail?.source !== 'user') return;

      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      debounceRef.current = setTimeout(() => {
        void pushLocalPreferences();
      }, 400);
    };

    const handleOnline = () => {
      if (hasPendingSync()) {
        void pushLocalPreferences();
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange);
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange);
      window.removeEventListener('online', handleOnline);
    };
  }, [enabled]);
}

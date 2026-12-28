import { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Laptop,
  Check,
  RotateCcw,
  Sparkles,
  Waves,
  Layers,
  Bookmark,
} from 'lucide-react';
import { useTheme } from '../../../hooks/useTheme';
import {
  DESIGN_SYSTEMS,
  THEME_PRESETS,
  GRADIENT_PRESETS,
  getDesignSystemDefinition,
  resolveActiveAccentHex,
  resolveActiveGradient,
  type ThemeMode,
  type AtmosphereTint,
} from '../../../lib/theme';
import { toastStore } from '../../../components/ui/toast/toastStore';

export function AppearanceSettingsPanel() {
  const {
    theme,
    isDark,
    setDesignSystem,
    setMode,
    setPaletteType,
    setAccent,
    setGradient,
    setTint,
    setGrain,
    resetToDefault,
  } = useTheme();

  const [customHexInput, setCustomHexInput] = useState<string>(
    theme.customHex || (isDark ? '#f08a59' : '#bf4520'),
  );
  const [customFromHex, setCustomFromHex] = useState<string>(
    theme.customGradient?.fromHex || (isDark ? '#06B6D4' : '#0891B2'),
  );
  const [customToHex, setCustomToHex] = useState<string>(
    theme.customGradient?.toHex || (isDark ? '#8B5CF6' : '#7C3AED'),
  );
  const [customAngle, setCustomAngle] = useState<number>(
    theme.customGradient?.angle || 135,
  );

  useEffect(() => {
    if (theme.customHex) {
      setCustomHexInput(theme.customHex);
    }
  }, [theme.customHex]);

  useEffect(() => {
    if (theme.customGradient) {
      setCustomFromHex(theme.customGradient.fromHex);
      setCustomToHex(theme.customGradient.toHex);
      setCustomAngle(theme.customGradient.angle);
    }
  }, [theme.customGradient]);

  const activeSystem = getDesignSystemDefinition(theme.designSystem);
  const currentAccentHex = resolveActiveAccentHex(theme, isDark);
  const currentGrad = resolveActiveGradient(theme, isDark);
  const isGradient = theme.paletteType === 'gradient';
  const previewBackground = isGradient
    ? `linear-gradient(${currentGrad.angle}deg, ${currentGrad.fromHex}, ${currentGrad.toHex})`
    : currentAccentHex;

  const handleCustomHexChange = (hex: string) => {
    setCustomHexInput(hex);
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      setAccent('custom', hex);
    }
  };

  const handleApplyCustomGradient = () => {
    if (/^#[0-9A-Fa-f]{6}$/.test(customFromHex) && /^#[0-9A-Fa-f]{6}$/.test(customToHex)) {
      setGradient('custom', {
        fromHex: customFromHex,
        toHex: customToHex,
        angle: customAngle,
      });
    }
  };

  const handleReset = () => {
    resetToDefault();
    toastStore.addToast({
      type: 'info',
      title: 'Appearance reset',
      message: `Restored ${activeSystem.name} defaults.`,
    });
  };

  const modes: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: 'auto', label: 'System', icon: <Laptop className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  const tints: { id: AtmosphereTint; label: string; desc: string }[] = [
    { id: 'off', label: 'Off', desc: 'Pure neutral base' },
    { id: 'subtle', label: 'Subtle', desc: 'Tinted atmospheric wash' },
    { id: 'rich', label: 'Rich', desc: 'Deep tinted workspace' },
  ];

  const angles = [
    { angle: 135, label: '135°' },
    { angle: 90, label: '90°' },
    { angle: 180, label: '180°' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Live Appearance Preview Plate */}
      <section aria-labelledby="live-preview-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <span id="live-preview-heading">Live Surface Preview</span>
          <span>
            {activeSystem.name} / {isDark ? 'Dark' : 'Light'}
          </span>
        </div>

        <div className="p-5 bg-[var(--background)]">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            {/* Typography & Action Specimen */}
            <div className="rounded-[var(--theme-radius-card)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--theme-shadow-surface)] flex flex-col justify-between gap-4 min-w-0">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-[var(--theme-radius-pill)] border-[length:var(--theme-border-width,1px)] border-[var(--primary-border)] bg-[var(--primary-soft)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                  Workspace Specimen
                </span>
                <h2 className="font-serif text-2xl font-normal leading-tight text-[var(--text-primary)]">
                  Research Notes &amp; Collected Plates
                </h2>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Surfaces, contrast ratios, radii, and accent cues adapt immediately across web and
                  desktop views.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span
                  className="btn-editorial h-8 px-3.5 text-[11px]"
                  style={
                    activeSystem.supportsCustomAccent
                      ? { background: previewBackground, borderColor: 'transparent' }
                      : undefined
                  }
                >
                  Primary Action
                </span>
                <span className="btn-editorial-ghost h-8 px-3.5 text-[11px]">
                  Secondary
                </span>
              </div>
            </div>

            {/* Mini Resource Card Specimen */}
            <div className="rounded-[var(--theme-radius-card)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--theme-shadow-surface)] flex flex-col justify-between gap-3 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface-well)] text-[var(--primary)]">
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      Systems Architecture Reference
                    </div>
                    <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      mindspace.local / drafting
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
                <div className="flex items-center justify-between">
                  <span>Geometry</span>
                  <span className="font-mono text-[10.5px] text-[var(--text-primary)]">
                    {activeSystem.geometryLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Grain Texture</span>
                  <span className="font-mono text-[10.5px] text-[var(--text-primary)]">
                    {theme.grain ? 'Active' : 'Off'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Design System Registry */}
      <section aria-labelledby="design-system-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span id="design-system-heading">Design System</span>
          </div>
          <span>{DESIGN_SYSTEMS.length} registered</span>
        </div>

        <div className="p-5 grid gap-3 sm:grid-cols-2">
          {DESIGN_SYSTEMS.map((system) => {
            const isSelected = activeSystem.id === system.id;
            return (
              <button
                key={system.id}
                type="button"
                onClick={() => setDesignSystem(system.id, false)}
                aria-pressed={isSelected}
                className={`group flex flex-col justify-between gap-3 rounded-[var(--theme-radius-card)] border-[length:var(--theme-border-width,1px)] p-4 text-left shadow-[var(--theme-shadow-surface)] transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[var(--primary)] bg-[var(--surface-subtle)]'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-serif text-xl leading-none text-[var(--text-primary)]">
                        {system.name}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                        {system.tagline}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {system.description}
                    </p>
                  </div>
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--theme-radius-pill)] border ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'border-[var(--border)] text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                  <span className="rounded-[var(--theme-radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {system.geometryLabel}
                  </span>
                  <span className="rounded-[var(--theme-radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {system.typographyLabel}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Color Mode & Palette */}
      <section aria-labelledby="mode-palette-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <span id="mode-palette-heading">Mode &amp; Palette</span>
          <span>
            {activeSystem.supportsCustomAccent
              ? isGradient
                ? 'Gradient Accent'
                : 'Solid Accent'
              : activeSystem.curatedPalette?.label || 'Curated Palette'}
          </span>
        </div>

        <div className="p-5 space-y-6">
          {/* Appearance Mode */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Appearance Mode
              </label>
              {!activeSystem.supportsMode && (
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--primary)]">
                  Light-only theme
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] overflow-hidden">
              {modes.map((m, idx) => {
                const isActive = theme.mode === m.id;
                const isDisabled = !activeSystem.supportsMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setMode(m.id)}
                    aria-pressed={isActive}
                    className={`flex h-9 items-center justify-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors ${
                      idx > 0 ? 'border-l-[length:var(--theme-border-width,1px)] border-[var(--border)]' : ''
                    } ${
                      isDisabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'
                    } ${
                      isActive
                        ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                        : isDisabled
                          ? 'text-[var(--text-muted)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Palette Type */}
          {!activeSystem.supportsCustomAccent && activeSystem.curatedPalette ? (
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Curated System Palette
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Locked to preserve {activeSystem.name} contrast
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { title: 'Light Mode Swatches', items: activeSystem.curatedPalette.lightSwatches },
                    { title: 'Dark Mode Swatches', items: activeSystem.curatedPalette.darkSwatches },
                  ] as const
                )
                  .filter((group) => group.items.length > 0)
                  .map((group) => (
                  <div
                    key={group.title}
                    className="rounded-card border border-[var(--border)] bg-[var(--surface-well)] p-3 space-y-2.5"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      {group.title}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.items.map((sw) => (
                        <div
                          key={sw.name}
                          className="flex items-center gap-1.5 rounded-control border border-[var(--border)] bg-[var(--surface)] px-2 py-1"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-[var(--border)]"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="text-[10.5px] text-[var(--text-secondary)]">
                            {sw.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
              <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Accent Palette
                </label>
                <div className="inline-flex rounded-[var(--theme-radius-control)] border border-[var(--border)] overflow-hidden text-[10px] font-mono uppercase tracking-[0.08em]">
                <button
                  type="button"
                  onClick={() => setPaletteType('solid')}
                  aria-pressed={!isGradient}
                  className={`h-7 px-3 font-medium transition-colors cursor-pointer ${
                    !isGradient
                      ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Solid
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteType('gradient')}
                  aria-pressed={isGradient}
                  className={`h-7 px-3 border-l border-[var(--border)] font-medium transition-colors cursor-pointer ${
                    isGradient
                      ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Gradient
                </button>
              </div>
            </div>

            {!isGradient ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {THEME_PRESETS.map((preset) => {
                    const isSelected = theme.accentId === preset.id;
                    const swatchHex = isDark ? preset.darkHex : preset.lightHex;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAccent(preset.id)}
                        aria-pressed={isSelected}
                        title={preset.name}
                        className={`group flex flex-col items-center justify-center gap-1.5 rounded-[var(--theme-radius-card)] border p-2.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)]'
                            : 'border-[var(--border)] hover:border-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full"
                          style={{ backgroundColor: swatchHex }}
                        >
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 stroke-[2.5] text-[var(--on-primary)]" aria-hidden="true" />
                          )}
                        </span>
                        <span className="w-full truncate text-center text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Solid Color */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-[var(--theme-radius-card)] border p-3 ${
                    theme.accentId === 'custom'
                      ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)]'
                      : 'border-[var(--border)] bg-[var(--surface-well)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full border border-[var(--border)] cursor-pointer">
                      <input
                        type="color"
                        aria-label="Pick custom accent color"
                        value={customHexInput}
                        onChange={(e) => handleCustomHexChange(e.target.value)}
                        className="absolute inset-0 h-9 w-9 cursor-pointer opacity-0"
                      />
                      <div className="h-full w-full" style={{ backgroundColor: customHexInput }} />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        Custom Solid Color
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Enter any 6-digit hex accent
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="Custom hex color code"
                      value={customHexInput}
                      onChange={(e) => handleCustomHexChange(e.target.value)}
                      placeholder="#f08a59"
                      maxLength={7}
                      className="h-8 w-24 rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-xs text-[var(--text-primary)] uppercase focus:border-[var(--primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setAccent('custom', customHexInput)}
                      className={`h-8 px-3 rounded-[var(--theme-radius-control)] font-mono text-[10.5px] uppercase tracking-[0.06em] font-semibold transition-colors cursor-pointer ${
                        theme.accentId === 'custom'
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {GRADIENT_PRESETS.map((preset) => {
                    const isSelected = theme.gradientId === preset.id;
                    const fromHex = isDark ? preset.fromHexDark : preset.fromHexLight;
                    const toHex = isDark ? preset.toHexDark : preset.toHexLight;
                    const gradientStyle = `linear-gradient(${preset.angle || 135}deg, ${fromHex}, ${toHex})`;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setGradient(preset.id)}
                        aria-pressed={isSelected}
                        title={preset.name}
                        className={`group flex flex-col items-center justify-center gap-1.5 rounded-[var(--theme-radius-card)] border p-2.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)]'
                            : 'border-[var(--border)] hover:border-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full"
                          style={{ background: gradientStyle }}
                        >
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 stroke-[2.5] text-white" aria-hidden="true" />
                          )}
                        </span>
                        <span className="w-full truncate text-center text-[11px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Duo Gradient */}
                <div
                  className={`rounded-[var(--theme-radius-card)] border p-3.5 space-y-3 ${
                    theme.gradientId === 'custom'
                      ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)]'
                      : 'border-[var(--border)] bg-[var(--surface-well)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-6 w-6 rounded-[var(--theme-radius-control)] border border-[var(--border)]"
                        style={{
                          background: `linear-gradient(${customAngle}deg, ${customFromHex}, ${customToHex})`,
                        }}
                      />
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        Custom Duo Gradient
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCustomGradient}
                      className={`h-8 px-3 rounded-[var(--theme-radius-control)] font-mono text-[10.5px] uppercase tracking-[0.06em] font-semibold transition-colors cursor-pointer ${
                        theme.gradientId === 'custom'
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      Apply Gradient
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="flex items-center gap-2 rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface)] px-2.5 h-9">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        From
                      </span>
                      <div className="relative h-5 w-5 shrink-0 overflow-hidden rounded-full border border-[var(--border)] cursor-pointer">
                        <input
                          type="color"
                          aria-label="Gradient start color"
                          value={customFromHex}
                          onChange={(e) => setCustomFromHex(e.target.value)}
                          className="absolute inset-0 h-7 w-7 opacity-0 cursor-pointer"
                        />
                        <div className="h-full w-full" style={{ backgroundColor: customFromHex }} />
                      </div>
                      <input
                        type="text"
                        aria-label="Gradient start hex"
                        value={customFromHex}
                        onChange={(e) => setCustomFromHex(e.target.value)}
                        maxLength={7}
                        className="w-full min-w-0 font-mono text-xs uppercase bg-transparent outline-none text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="flex items-center gap-2 rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface)] px-2.5 h-9">
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                        To
                      </span>
                      <div className="relative h-5 w-5 shrink-0 overflow-hidden rounded-full border border-[var(--border)] cursor-pointer">
                        <input
                          type="color"
                          aria-label="Gradient end color"
                          value={customToHex}
                          onChange={(e) => setCustomToHex(e.target.value)}
                          className="absolute inset-0 h-7 w-7 opacity-0 cursor-pointer"
                        />
                        <div className="h-full w-full" style={{ backgroundColor: customToHex }} />
                      </div>
                      <input
                        type="text"
                        aria-label="Gradient end hex"
                        value={customToHex}
                        onChange={(e) => setCustomToHex(e.target.value)}
                        maxLength={7}
                        className="w-full min-w-0 font-mono text-xs uppercase bg-transparent outline-none text-[var(--text-primary)]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Gradient Angle
                    </span>
                    <div className="flex items-center gap-1">
                      {angles.map((a) => (
                        <button
                          key={a.angle}
                          type="button"
                          onClick={() => setCustomAngle(a.angle)}
                          className={`h-7 px-2.5 rounded-[var(--theme-radius-control)] font-mono text-[11px] transition-colors cursor-pointer ${
                            customAngle === a.angle
                              ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border)] font-semibold'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}
        </div>
      </section>

      {/* 4. Atmosphere & Texture */}
      <section aria-labelledby="atmosphere-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span id="atmosphere-heading">Atmosphere &amp; Texture</span>
          </div>
          <span>
            {activeSystem.supportsCustomAccent
              ? tints.find((t) => t.id === theme.tint)?.desc
              : theme.grain
                ? 'Warm paper grain'
                : 'Flat surface'}
          </span>
        </div>

        <div className="p-5 space-y-4">
          {activeSystem.supportsCustomAccent && (
            <div className="space-y-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Atmosphere Wash
              </label>
              <div className="grid grid-cols-3 rounded-[var(--theme-radius-control)] border border-[var(--border)] overflow-hidden">
                {tints.map((t, idx) => {
                  const isActive = theme.tint === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTint(t.id)}
                      aria-pressed={isActive}
                      className={`flex h-9 items-center justify-center font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                        idx > 0 ? 'border-l border-[var(--border)]' : ''
                      } ${
                        isActive
                          ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 rounded-[var(--theme-radius-card)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface-well)] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <Waves className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  Anti-Banding Texture
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Subtle micro-grain that disperses dark gradient banding
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={theme.grain}
              onClick={() => setGrain(!theme.grain)}
              className={`h-8 shrink-0 px-3.5 rounded-[var(--theme-radius-control)] font-mono text-[10.5px] uppercase tracking-[0.08em] font-semibold transition-colors cursor-pointer border-[length:var(--theme-border-width,1px)] ${
                theme.grain
                  ? 'bg-[var(--text-primary)] text-[var(--background)] border-[var(--text-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {theme.grain ? 'Enabled' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
            <span className="text-[11px] text-[var(--text-muted)]">
              Changes sync automatically across your signed-in devices.
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] px-3 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] shadow-[var(--theme-shadow-surface)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

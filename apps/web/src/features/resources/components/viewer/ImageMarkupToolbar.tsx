import {
  MousePointer2,
  Pencil,
  Highlighter,
  MoveUpRight,
  Square,
  Type,
  Undo2,
  Redo2,
  Trash2,
  Check,
  Save,
  Loader2,
} from 'lucide-react';
import type { AnnotationTool } from './annotation-types';

export interface ImageMarkupToolbarProps {
  activeTool: AnnotationTool;
  onSelectTool: (tool: AnnotationTool) => void;
  color: string;
  onSelectColor: (color: string) => void;
  strokeWidth: number;
  onSelectStrokeWidth: (width: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearAll: () => void;
  onDone: () => void;
  onSave?: () => Promise<void> | void;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
}

const COLOR_PALETTE = [
  { name: 'Red', hex: '#ef4444' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Blue', hex: '#3b82f6' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Dark', hex: '#18181b' },
];

const STROKE_WIDTHS = [
  { label: 'S', width: 2 },
  { label: 'M', width: 4 },
  { label: 'L', width: 8 },
];

export function ImageMarkupToolbar({
  activeTool,
  onSelectTool,
  color,
  onSelectColor,
  strokeWidth,
  onSelectStrokeWidth,
  onUndo,
  onRedo,
  onClearAll,
  onDone,
  onSave,
  saveStatus = 'idle',
}: ImageMarkupToolbarProps) {
  return (
    <div
      data-interactive="true"
      className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 rounded-full border border-white/20 bg-black/85 px-3 py-1.5 text-white/90 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-150"
    >
      {/* 1. Tools */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onSelectTool('select')}
          title="Select / Move Canvas (or hold Space to pan)"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'select' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <MousePointer2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('pen')}
          title="Pen (Draw smooth lines)"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'pen' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('highlighter')}
          title="Highlighter (Semi-transparent overlay)"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'highlighter' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('arrow')}
          title="Arrow (Draw directional arrows)"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'arrow' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <MoveUpRight className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('rectangle')}
          title="Box / Rectangle outline"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'rectangle' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <Square className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTool('text')}
          title="Text Label (Click on canvas to type)"
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            activeTool === 'text' ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/70'
          }`}
        >
          <Type className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 2. Color Palette */}
      <div className="flex items-center gap-1.5 px-1">
        {COLOR_PALETTE.map((c) => (
          <button
            key={c.hex}
            type="button"
            onClick={() => onSelectColor(c.hex)}
            title={c.name}
            style={{ backgroundColor: c.hex }}
            className={`h-4.5 w-4.5 rounded-full transition-transform cursor-pointer border ${
              color === c.hex
                ? 'scale-125 ring-2 ring-white/80 ring-offset-1 ring-offset-black border-transparent'
                : 'border-white/20 hover:scale-110 opacity-80 hover:opacity-100'
            }`}
          />
        ))}
      </div>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 3. Stroke Width */}
      <div className="flex items-center gap-0.5">
        {STROKE_WIDTHS.map((s) => (
          <button
            key={s.width}
            type="button"
            onClick={() => onSelectStrokeWidth(s.width)}
            title={`Stroke Width ${s.width}px`}
            className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold transition-colors cursor-pointer ${
              strokeWidth === s.width ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/60'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 4. Undo / Redo / Clear */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 text-white/80 transition-colors cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 text-white/80 transition-colors cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onClearAll}
          title="Clear All Markings"
          className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-rose-500/30 text-rose-300 transition-colors cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 5. Save Button */}
      {onSave && (
        <button
          type="button"
          onClick={() => onSave()}
          disabled={saveStatus === 'saving'}
          title="Save Markings to Resource (Ctrl+S)"
          className={`flex h-7 items-center gap-1.5 px-3 rounded-full text-xs font-medium transition-all cursor-pointer ${
            saveStatus === 'saving'
              ? 'bg-amber-500/25 text-amber-300 border border-amber-500/30 cursor-wait'
              : saveStatus === 'saved'
              ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
              : saveStatus === 'error'
              ? 'bg-rose-500/30 text-rose-300 border border-rose-500/40'
              : 'bg-white/15 hover:bg-white/25 text-white/90 border border-white/20'
          }`}
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : saveStatus === 'saved' ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Saved</span>
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" />
              <span>Save</span>
            </>
          )}
        </button>
      )}

      {/* 6. Done Button */}
      <button
        type="button"
        onClick={onDone}
        title="Exit Draw Mode (D / Esc)"
        className="flex h-7 items-center gap-1 px-2.5 rounded-full bg-emerald-500/30 hover:bg-emerald-500/40 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
      >
        <Check className="h-3.5 w-3.5" />
        <span>Done</span>
      </button>
    </div>
  );
}

import { useRef, useEffect, useState, useMemo } from 'react';
import type {
  AnnotationElement,
  PenElement,
  HighlighterElement,
  ArrowElement,
  RectangleElement,
  TextElement,
  Point,
  AnnotationTool,
} from './annotation-types';

export interface ImageAnnotationOverlayProps {
  naturalWidth: number;
  naturalHeight: number;
  elements: AnnotationElement[];
  selectedElementId?: string | null;
  activeDraft: AnnotationElement | null;
  activeTextDraft: {
    id: string;
    x: number;
    y: number;
    text: string;
    fontSize: number;
  } | null;
  isDrawMode: boolean;
  isSpacePressed: boolean;
  activeTool?: AnnotationTool;
  style: React.CSSProperties;
  onCommitText: (text: string) => void;
  onCancelText: () => void;
  onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => void;
}

export function ImageAnnotationOverlay({
  naturalWidth,
  naturalHeight,
  elements,
  selectedElementId,
  activeDraft,
  activeTextDraft,
  isDrawMode,
  isSpacePressed,
  activeTool = 'pen',
  style,
  onCommitText,
  onCancelText,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: ImageAnnotationOverlayProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [textInputVal, setTextInputVal] = useState('');
  const textDraftSettledRef = useRef(false);

  // Reset text input when text draft changes
  useEffect(() => {
    if (activeTextDraft) {
      textDraftSettledRef.current = false;
      setTextInputVal(activeTextDraft.text || '');
    }
  }, [activeTextDraft]);

  const cursorClass =
    activeTool === 'select'
      ? 'cursor-default'
      : activeTool === 'text'
      ? 'cursor-text'
      : 'cursor-crosshair';

  const pointerEventsClass =
    isDrawMode && !isSpacePressed
      ? `pointer-events-auto ${cursorClass}`
      : 'pointer-events-none';

  const selectedElement = useMemo(() => {
    if (!selectedElementId) return null;
    return elements.find((el) => el.id === selectedElementId) || null;
  }, [elements, selectedElementId]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${naturalWidth} ${naturalHeight}`}
      preserveAspectRatio="none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        ...style,
        position: 'absolute',
      }}
      className={`max-h-[82%] max-w-[88%] select-none ${pointerEventsClass}`}
    >
      <defs>
        {/* Filter for text drop shadow */}
        <filter id="annotation-shadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.6" />
        </filter>
      </defs>

      {/* 1. Committed Elements */}
      {elements.map((el) => (
        <AnnotationItem key={el.id} element={el} />
      ))}

      {/* 2. Selected Element Bounding Box */}
      {selectedElement && <SelectionHighlight element={selectedElement} />}

      {/* 3. Active In-Progress Draft */}
      {activeDraft && <AnnotationItem element={activeDraft} isDraft />}

      {/* 4. Inline Text Input Editor via SVG ForeignObject (Transparent Background) */}
      {activeTextDraft && (
        <foreignObject
          x={activeTextDraft.x}
          y={activeTextDraft.y}
          width={Math.max(280, naturalWidth * 0.4)}
          height={Math.max(60, activeTextDraft.fontSize * 2.5)}
          className="overflow-visible pointer-events-auto"
        >
          <div className="flex items-center gap-1.5 p-1 rounded-md bg-black/40 border border-dashed border-white/60 backdrop-blur-sm">
            <input
              type="text"
              autoFocus
              value={textInputVal}
              onChange={(e) => setTextInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (!textDraftSettledRef.current) {
                    textDraftSettledRef.current = true;
                    onCommitText(textInputVal);
                  }
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  if (!textDraftSettledRef.current) {
                    textDraftSettledRef.current = true;
                    onCancelText();
                  }
                }
              }}
              onBlur={() => {
                if (!textDraftSettledRef.current) {
                  textDraftSettledRef.current = true;
                  onCommitText(textInputVal);
                }
              }}
              placeholder="Type note (Enter to save)..."
              style={{
                fontSize: `${Math.max(14, activeTextDraft.fontSize * 0.85)}px`,
                textShadow: '0 1px 3px rgba(0,0,0,0.8)',
              }}
              className="w-full bg-transparent text-white px-2 py-0.5 outline-none font-bold placeholder:text-white/50"
            />
          </div>
        </foreignObject>
      )}
    </svg>
  );
}

function AnnotationItem({ element, isDraft = false }: { element: AnnotationElement; isDraft?: boolean }) {
  if (element.type === 'pen') {
    return <PenPath element={element} isDraft={isDraft} />;
  }
  if (element.type === 'highlighter') {
    return <HighlighterPath element={element} isDraft={isDraft} />;
  }
  if (element.type === 'arrow') {
    return <ArrowPath element={element} isDraft={isDraft} />;
  }
  if (element.type === 'rectangle') {
    return <RectanglePath element={element} isDraft={isDraft} />;
  }
  if (element.type === 'text') {
    return <TextItem element={element} />;
  }
  return null;
}

function PenPath({ element, isDraft }: { element: PenElement; isDraft?: boolean }) {
  const pathData = buildSmoothSvgPath(element.points);
  if (!pathData) return null;

  return (
    <path
      d={pathData}
      stroke={element.color}
      strokeWidth={element.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      opacity={isDraft ? 0.9 : 1}
      filter="url(#annotation-shadow)"
    />
  );
}

function HighlighterPath({ element, isDraft }: { element: HighlighterElement; isDraft?: boolean }) {
  const pathData = buildLinearSvgPath(element.points);
  if (!pathData) return null;

  return (
    <path
      d={pathData}
      stroke={element.color}
      strokeWidth={element.strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="round"
      fill="none"
      opacity={isDraft ? 0.5 : element.opacity || 0.45}
      style={{ mixBlendMode: 'multiply' }}
    />
  );
}

function ArrowPath({ element, isDraft }: { element: ArrowElement; isDraft?: boolean }) {
  const { startX, startY, endX, endY, color, strokeWidth } = element;
  const headLength = Math.max(16, strokeWidth * 3.5);
  const angle = Math.atan2(endY - startY, endX - startX);

  const p1x = endX - headLength * Math.cos(angle - Math.PI / 6);
  const p1y = endY - headLength * Math.sin(angle - Math.PI / 6);
  const p2x = endX - headLength * Math.cos(angle + Math.PI / 6);
  const p2y = endY - headLength * Math.sin(angle + Math.PI / 6);

  return (
    <g opacity={isDraft ? 0.9 : 1} filter="url(#annotation-shadow)">
      {/* Shaft */}
      <line
        x1={startX}
        y1={startY}
        x2={endX}
        y2={endY}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      {/* Head */}
      <polygon
        points={`${endX},${endY} ${p1x},${p1y} ${p2x},${p2y}`}
        fill={color}
      />
    </g>
  );
}

function RectanglePath({ element, isDraft }: { element: RectangleElement; isDraft?: boolean }) {
  const { x, y, width, height, color, strokeWidth } = element;
  if (width === 0 && height === 0) return null;

  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={Math.min(8, width / 4, height / 4)}
      stroke={color}
      strokeWidth={strokeWidth}
      fill="none"
      opacity={isDraft ? 0.9 : 1}
      filter="url(#annotation-shadow)"
    />
  );
}

function TextItem({ element }: { element: TextElement }) {
  const { x, y, text, color, fontSize } = element;

  return (
    <g filter="url(#annotation-shadow)">
      {/* 100% Transparent Background - text outline for high contrast on any background */}
      <text
        x={x}
        y={y + fontSize}
        fill={color}
        fontSize={fontSize}
        fontWeight="bold"
        fontFamily="system-ui, -apple-system, sans-serif"
        stroke="#000000"
        strokeWidth={Math.max(1, fontSize * 0.08)}
        style={{ paintOrder: 'stroke fill' }}
      >
        {text}
      </text>
    </g>
  );
}

function SelectionHighlight({ element }: { element: AnnotationElement }) {
  const bbox = getElementBoundingBox(element);
  if (!bbox) return null;

  const pad = 6;
  return (
    <rect
      x={bbox.x - pad}
      y={bbox.y - pad}
      width={bbox.width + pad * 2}
      height={bbox.height + pad * 2}
      rx={4}
      stroke="#38bdf8"
      strokeWidth={1.5}
      strokeDasharray="4 4"
      fill="rgba(56, 189, 248, 0.08)"
      className="pointer-events-none animate-pulse"
    />
  );
}

function getElementBoundingBox(el: AnnotationElement): { x: number; y: number; width: number; height: number } | null {
  if (el.type === 'rectangle') {
    return { x: el.x, y: el.y, width: el.width, height: el.height };
  }
  if (el.type === 'arrow') {
    const minX = Math.min(el.startX, el.endX);
    const minY = Math.min(el.startY, el.endY);
    return {
      x: minX,
      y: minY,
      width: Math.abs(el.endX - el.startX),
      height: Math.abs(el.endY - el.startY),
    };
  }
  if (el.type === 'text') {
    const width = Math.max(30, el.text.length * el.fontSize * 0.65);
    const height = el.fontSize * 1.3;
    return { x: el.x, y: el.y, width, height };
  }
  if (el.type === 'pen' || el.type === 'highlighter') {
    if (el.points.length === 0) return null;
    let minX = el.points[0].x;
    let maxX = el.points[0].x;
    let minY = el.points[0].y;
    let maxY = el.points[0].y;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }
  return null;
}

/**
 * Builds smooth bezier SVG path using midpoints
 */
function buildSmoothSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y}, ${xc} ${yc}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function buildLinearSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  return d;
}

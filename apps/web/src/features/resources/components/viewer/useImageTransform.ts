import { useState, useRef, useEffect, useCallback } from 'react';

export interface Position {
  x: number;
  y: number;
}

export interface UseImageTransformOptions {
  minScale?: number;
  maxScale?: number;
  initialScale?: number;
  enabled?: boolean;
}

export function useImageTransform(options: UseImageTransformOptions = {}) {
  const { minScale = 0.1, maxScale = 10, initialScale = 1, enabled = true } = options;

  const [scale, setScale] = useState<number>(initialScale);
  const [position, setPosition] = useState<Position>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState<number>(0);
  const [flipH, setFlipH] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ clientX: number; clientY: number; posX: number; posY: number } | null>(null);
  const hasMovedRef = useRef<boolean>(false);
  const lastZoomScaleRef = useRef<number>(2);
  const scaleRef = useRef<number>(scale);
  scaleRef.current = scale;

  // Safe ref callback that updates state to re-bind event listeners when DOM nodes change
  const containerRefCallback = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    setContainerEl(node);
  }, []);

  // Reset all transforms to initial centered state
  const resetTransform = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
    setFlipH(false);
  }, []);

  // Robust zoom setter with NaN guard and optional focal point
  const setZoom = useCallback(
    (target: number | ((prev: number) => number), focalPoint?: { x: number; y: number }) => {
      setScale((currentScale) => {
        const safeCurrent =
          typeof currentScale === 'number' && !Number.isNaN(currentScale) && currentScale > 0
            ? currentScale
            : 1;

        const evaluated = typeof target === 'function' ? target(safeCurrent) : target;
        const safeTarget =
          typeof evaluated === 'number' && !Number.isNaN(evaluated) ? evaluated : safeCurrent;

        const clampedScale = Math.min(Math.max(safeTarget, minScale), maxScale);

        if (focalPoint && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const xm = focalPoint.x - rect.left - rect.width / 2;
            const ym = focalPoint.y - rect.top - rect.height / 2;
            const ratio = clampedScale / safeCurrent;

            setPosition((pos) => {
              const safeX = typeof pos.x === 'number' && !Number.isNaN(pos.x) ? pos.x : 0;
              const safeY = typeof pos.y === 'number' && !Number.isNaN(pos.y) ? pos.y : 0;
              return {
                x: xm - (xm - safeX) * ratio,
                y: ym - (ym - safeY) * ratio,
              };
            });
          }
        }
        return clampedScale;
      });
    },
    [minScale, maxScale]
  );

  // zoomIn: Guards against React SyntheticEvent when passed directly to onClick
  const zoomIn = useCallback(
    (arg?: unknown) => {
      const factor = typeof arg === 'number' && !Number.isNaN(arg) && arg > 0 ? arg : 1.25;
      setZoom((current) => current * factor);
    },
    [setZoom]
  );

  // zoomOut: Guards against React SyntheticEvent when passed directly to onClick
  const zoomOut = useCallback(
    (arg?: unknown) => {
      const factor = typeof arg === 'number' && !Number.isNaN(arg) && arg > 0 ? arg : 1.25;
      setZoom((current) => current / factor);
    },
    [setZoom]
  );

  const rotateCw = useCallback(() => {
    setRotation((prev) => (prev + 90) % 360);
  }, []);

  const rotateCcw = useCallback(() => {
    setRotation((prev) => (prev + 270) % 360);
  }, []);

  const toggleFlipH = useCallback(() => {
    setFlipH((prev) => !prev);
  }, []);

  const toggleFitActual = useCallback(() => {
    const current = scaleRef.current;
    const safe = typeof current === 'number' && !Number.isNaN(current) ? current : 1;
    if (Math.abs(safe - 1) < 0.05) {
      const target = Math.min(Math.max(lastZoomScaleRef.current || 2, minScale), maxScale);
      setScale(target);
      return;
    }
    lastZoomScaleRef.current = safe;
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, [minScale, maxScale]);

  // Pointer Drag Handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled) return;
      if (e.button !== 0 && e.button !== 1) return;

      const target = e.target as HTMLElement;
      if (target.closest('button, [data-interactive="true"]')) return;

      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignored
      }

      const safePosX = typeof position.x === 'number' && !Number.isNaN(position.x) ? position.x : 0;
      const safePosY = typeof position.y === 'number' && !Number.isNaN(position.y) ? position.y : 0;

      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        posX: safePosX,
        posY: safePosY,
      };
      hasMovedRef.current = false;
      setIsDragging(true);
    },
    [enabled, position]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging || !dragStartRef.current) return;
      const dx = e.clientX - dragStartRef.current.clientX;
      const dy = e.clientY - dragStartRef.current.clientY;

      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        hasMovedRef.current = true;
      }

      setPosition({
        x: dragStartRef.current.posX + dx,
        y: dragStartRef.current.posY + dy,
      });
    },
    [isDragging]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isDragging) return;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignored
      }
      setIsDragging(false);
      dragStartRef.current = null;
    },
    [isDragging]
  );

  // Mouse Wheel Zoom: Bound directly to containerEl so it re-binds cleanly when container moves
  useEffect(() => {
    if (!containerEl || !enabled) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = containerEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const xm = e.clientX - rect.left - rect.width / 2;
      const ym = e.clientY - rect.top - rect.height / 2;

      // Normalize scroll deltas across different input devices
      let delta = e.deltaY;
      if (e.deltaMode === 1) delta *= 25; // Line delta
      if (e.deltaMode === 2) delta *= 80; // Page delta
      delta = Math.max(-120, Math.min(120, delta));

      const zoomFactor = Math.exp(-delta * 0.0025);
      if (!Number.isFinite(xm) || !Number.isFinite(ym) || !Number.isFinite(zoomFactor)) return;

      setScale((currentScale) => {
        const safeCurrent =
          typeof currentScale === 'number' && !Number.isNaN(currentScale) && currentScale > 0
            ? currentScale
            : 1;

        const nextScale = Math.min(Math.max(safeCurrent * zoomFactor, minScale), maxScale);
        const ratio = nextScale / safeCurrent;

        setPosition((pos) => {
          const safeX = typeof pos.x === 'number' && !Number.isNaN(pos.x) ? pos.x : 0;
          const safeY = typeof pos.y === 'number' && !Number.isNaN(pos.y) ? pos.y : 0;
          return {
            x: xm - (xm - safeX) * ratio,
            y: ym - (ym - safeY) * ratio,
          };
        });

        return nextScale;
      });
    };

    containerEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      containerEl.removeEventListener('wheel', handleWheel);
    };
  }, [containerEl, enabled, minScale, maxScale]);

  return {
    scale,
    position,
    rotation,
    flipH,
    isDragging,
    containerRef,
    containerRefCallback,
    hasMovedRef,
    setScale,
    setPosition,
    setZoom,
    zoomIn,
    zoomOut,
    rotateCw,
    rotateCcw,
    toggleFlipH,
    toggleFitActual,
    resetTransform,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}

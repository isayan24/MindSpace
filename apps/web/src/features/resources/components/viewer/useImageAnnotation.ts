import { useState, useRef, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../../../../lib/api';
import type {
  AnnotationTool,
  AnnotationElement,
  ImageAnnotationData,
  AutoSaveStatus,
  Point,
  PenElement,
  HighlighterElement,
  ArrowElement,
  RectangleElement,
  TextElement,
} from './annotation-types';

export interface UseImageAnnotationOptions {
  resourceId: string;
  initialData?: ImageAnnotationData | null;
  naturalDimensions?: { width: number; height: number } | null;
}

export function useImageAnnotation({
  resourceId,
  initialData,
  naturalDimensions,
}: UseImageAnnotationOptions) {
  const queryClient = useQueryClient();

  const [isDrawMode, setIsDrawMode] = useState(false);
  const [activeTool, setActiveTool] = useState<AnnotationTool>('pen');
  const [color, setColor] = useState('#ef4444'); // Default red
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [elements, setElements] = useState<AnnotationElement[]>(() => initialData?.elements || []);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [activeDraft, setActiveDraft] = useState<AnnotationElement | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<AutoSaveStatus>('idle');
  const [activeTextDraft, setActiveTextDraft] = useState<{
    id: string;
    x: number;
    y: number;
    text: string;
    fontSize: number;
  } | null>(null);

  // Undo / Redo stacks
  const undoStackRef = useRef<AnnotationElement[][]>([]);
  const redoStackRef = useRef<AnnotationElement[][]>([]);

  // Track latest elements & debounce timer for auto-save
  const elementsRef = useRef<AnnotationElement[]>(elements);
  elementsRef.current = elements;

  const saveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const savedStatusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (savedStatusTimerRef.current) {
        clearTimeout(savedStatusTimerRef.current);
        savedStatusTimerRef.current = null;
      }
    };
  }, []);
  const isDirtyRef = useRef(false);

  // Select tool drag reference
  const selectDragRef = useRef<{
    startX: number;
    startY: number;
    origElement: AnnotationElement;
  } | null>(null);

  // Synchronize state when active resource ID changes OR when initialData arrives asynchronously while not dirty
  const prevResourceIdRef = useRef(resourceId);
  const initialLoadedRef = useRef(false);

  useEffect(() => {
    const isNewResource = prevResourceIdRef.current !== resourceId;
    if (isNewResource) {
      prevResourceIdRef.current = resourceId;
      initialLoadedRef.current = false;
    }

    const loaded = initialData?.elements || [];

    // 1. If switching to a different resource: full reset and load
    if (isNewResource) {
      setElements(loaded);
      elementsRef.current = loaded;
      undoStackRef.current = [];
      redoStackRef.current = [];
      setActiveDraft(null);
      setActiveTextDraft(null);
      setSelectedElementId(null);
      isDirtyRef.current = false;
      setSaveStatus('idle');
      initialLoadedRef.current = loaded.length > 0;
      return;
    }

    // 2. If same resource, but we have not loaded saved elements yet and initialData arrived from DB:
    if (!isDirtyRef.current && loaded.length > 0 && !initialLoadedRef.current) {
      setElements(loaded);
      elementsRef.current = loaded;
      initialLoadedRef.current = true;
    }
  }, [resourceId, initialData]);

  // Immediate save flush
  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (!isDirtyRef.current) return;
    isDirtyRef.current = false;

    try {
      setSaveStatus('saving');
      const payload: ImageAnnotationData = {
        version: 1,
        updatedAt: new Date().toISOString(),
        elements: elementsRef.current,
      };

      await api.resources.update(resourceId, {
        metadata: {
          annotations: payload,
        },
      });

      // 1. Synchronize in-memory TanStack query cache for all resource list queries
      queryClient.setQueriesData(
        { queryKey: ['resources'] },
        (oldData: unknown) => {
          if (!Array.isArray(oldData)) return oldData;
          return oldData.map((res: any) =>
            res.id === resourceId
              ? {
                  ...res,
                  metadata: {
                    ...(res.metadata || {}),
                    annotations: payload,
                  },
                }
              : res
          );
        }
      );

      // 2. Synchronize singular resource query cache (used by preview in ExplorerView)
      queryClient.setQueryData(
        ['resource', resourceId],
        (oldData: unknown) => {
          if (!oldData || typeof oldData !== 'object') return oldData;
          return {
            ...(oldData as Record<string, unknown>),
            metadata: {
              ...(((oldData as any).metadata) || {}),
              annotations: payload,
            },
          };
        }
      );

      initialLoadedRef.current = true;
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['resource', resourceId] });

      if (isMountedRef.current) {
        setSaveStatus('saved');
        if (savedStatusTimerRef.current) clearTimeout(savedStatusTimerRef.current);
        savedStatusTimerRef.current = setTimeout(() => {
          savedStatusTimerRef.current = null;
          if (isMountedRef.current) {
            setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
          }
        }, 2500);
      }
    } catch (err) {
      console.error('[useImageAnnotation] Auto-save error:', err);
      if (isMountedRef.current) {
        setSaveStatus('error');
      }
    }
  }, [resourceId, queryClient]);

  // Explicit save action
  const save = useCallback(async () => {
    isDirtyRef.current = true;
    await flushSave();
  }, [flushSave]);

  // Debounced save trigger
  const scheduleSave = useCallback(() => {
    isDirtyRef.current = true;
    setSaveStatus('saving');

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      flushSave();
    }, 1500);
  }, [flushSave]);

  // Flush on unmount or beforeunload
  useEffect(() => {
    return () => {
      if (isDirtyRef.current) {
        flushSave();
      }
    };
  }, [flushSave]);

  // Spacebar pan listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && isDrawMode) {
        const activeTag = (document.activeElement?.tagName || '').toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea') return;
        setIsSpacePressed(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isDrawMode]);

  // Commit new elements and push to history
  const commitElements = useCallback(
    (newElements: AnnotationElement[]) => {
      undoStackRef.current.push([...elementsRef.current]);
      redoStackRef.current = []; // Clear redo stack on new action
      elementsRef.current = newElements;
      setElements(newElements);
      scheduleSave();
    },
    [scheduleSave]
  );

  // Undo
  const undo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const previous = undoStackRef.current.pop()!;
    redoStackRef.current.push([...elementsRef.current]);
    elementsRef.current = previous;
    setElements(previous);
    scheduleSave();
  }, [scheduleSave]);

  // Redo
  const redo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push([...elementsRef.current]);
    elementsRef.current = next;
    setElements(next);
    scheduleSave();
  }, [scheduleSave]);

  // Clear all markings
  const clearAll = useCallback(() => {
    if (elementsRef.current.length === 0) return;
    commitElements([]);
    setSelectedElementId(null);
  }, [commitElements]);

  // Delete currently selected element
  const deleteSelectedElement = useCallback(() => {
    if (!selectedElementId) return;
    const remaining = elementsRef.current.filter((el) => el.id !== selectedElementId);
    commitElements(remaining);
    setSelectedElementId(null);
  }, [selectedElementId, commitElements]);

  // Keyboard shortcuts for Undo/Redo/Draw Mode/Delete
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const activeTag = (activeEl?.tagName || '').toLowerCase();
      if (
        activeTag === 'input' ||
        activeTag === 'textarea' ||
        activeEl?.isContentEditable ||
        Boolean(activeEl?.closest?.('[contenteditable="true"], .ProseMirror'))
      ) {
        return;
      }

      if (e.key === 'd' || e.key === 'D') {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setIsDrawMode((prev) => {
            const next = !prev;
            if (!next) {
              flushSave();
            }
            return next;
          });
        }
        return;
      }

      // Remaining annotation shortcuts only apply while actively drawing
      if (!isDrawMode) return;

      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        redo();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedElementId) {
          e.preventDefault();
          deleteSelectedElement();
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        flushSave();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawMode, undo, redo, flushSave, selectedElementId, deleteSelectedElement]);

  // Convert client viewport coordinates to natural image coordinates via SVG inverse matrix
  const getNaturalCoords = useCallback(
    (clientX: number, clientY: number, svgEl: SVGSVGElement | null): Point | null => {
      if (!svgEl) return null;
      try {
        const ctm = svgEl.getScreenCTM();
        if (!ctm) return null;
        const pt = svgEl.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const transformed = pt.matrixTransform(ctm.inverse());
        return {
          x: Math.round(transformed.x),
          y: Math.round(transformed.y),
        };
      } catch {
        return null;
      }
    },
    []
  );

  // Pointer Down on SVG
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>): boolean => {
      if (!isDrawMode || isSpacePressed) return false;
      if (e.button !== 0) return false; // Left click only

      const svgEl = e.currentTarget;
      const coords = getNaturalCoords(e.clientX, e.clientY, svgEl);
      if (!coords) return false;

      // Handle SELECT tool
      if (activeTool === 'select') {
        const hit = [...elementsRef.current].reverse().find((el) => hitTestElement(el, coords));
        if (hit) {
          e.preventDefault();
          e.stopPropagation();
          try {
            svgEl.setPointerCapture(e.pointerId);
          } catch {}
          setSelectedElementId(hit.id);
          selectDragRef.current = {
            startX: coords.x,
            startY: coords.y,
            origElement: JSON.parse(JSON.stringify(hit)),
          };
          return true; // Handled selection
        } else {
          setSelectedElementId(null);
          selectDragRef.current = null;
          return false; // Handled as canvas pan in ImageViewer
        }
      }

      e.preventDefault();
      e.stopPropagation();

      try {
        svgEl.setPointerCapture(e.pointerId);
      } catch {}

      // If text tool, initialize active text draft
      if (activeTool === 'text') {
        const baseHeight = naturalDimensions?.height || 800;
        const dynamicFontSize = Math.max(16, Math.round(baseHeight * 0.035));

        setActiveTextDraft({
          id: `text-${Date.now()}`,
          x: coords.x,
          y: coords.y,
          text: '',
          fontSize: dynamicFontSize,
        });
        return true;
      }

      const id = `${activeTool}-${Date.now()}`;

      if (activeTool === 'pen') {
        const penEl: PenElement = {
          id,
          type: 'pen',
          color,
          strokeWidth,
          points: [coords],
        };
        setActiveDraft(penEl);
      } else if (activeTool === 'highlighter') {
        const hlEl: HighlighterElement = {
          id,
          type: 'highlighter',
          color,
          strokeWidth: strokeWidth * 3.5,
          opacity: 0.45,
          points: [coords],
        };
        setActiveDraft(hlEl);
      } else if (activeTool === 'arrow') {
        const arrowEl: ArrowElement = {
          id,
          type: 'arrow',
          color,
          strokeWidth,
          startX: coords.x,
          startY: coords.y,
          endX: coords.x,
          endY: coords.y,
        };
        setActiveDraft(arrowEl);
      } else if (activeTool === 'rectangle') {
        const rectEl: RectangleElement = {
          id,
          type: 'rectangle',
          color,
          strokeWidth,
          startX: coords.x,
          startY: coords.y,
          x: coords.x,
          y: coords.y,
          width: 0,
          height: 0,
        };
        setActiveDraft(rectEl);
      }

      return true;
    },
    [isDrawMode, isSpacePressed, activeTool, color, strokeWidth, naturalDimensions, getNaturalCoords]
  );

  // Pointer Move on SVG
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const svgEl = e.currentTarget;
      const coords = getNaturalCoords(e.clientX, e.clientY, svgEl);
      if (!coords) return;

      // Handle SELECT tool dragging
      if (activeTool === 'select' && selectDragRef.current) {
        const dx = coords.x - selectDragRef.current.startX;
        const dy = coords.y - selectDragRef.current.startY;
        const orig = selectDragRef.current.origElement;

        setElements((curr) =>
          curr.map((el) => {
            if (el.id !== orig.id) return el;
            if (el.type === 'pen' || el.type === 'highlighter') {
              const origPen = orig as PenElement | HighlighterElement;
              return {
                ...el,
                points: origPen.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
              };
            }
            if (el.type === 'rectangle') {
              const origRect = orig as RectangleElement;
              return {
                ...el,
                x: origRect.x + dx,
                y: origRect.y + dy,
              };
            }
            if (el.type === 'arrow') {
              const origArrow = orig as ArrowElement;
              return {
                ...el,
                startX: origArrow.startX + dx,
                startY: origArrow.startY + dy,
                endX: origArrow.endX + dx,
                endY: origArrow.endY + dy,
              };
            }
            if (el.type === 'text') {
              const origText = orig as TextElement;
              return {
                ...el,
                x: origText.x + dx,
                y: origText.y + dy,
              };
            }
            return el;
          })
        );
        return;
      }

      if (!activeDraft) return;

      if (activeDraft.type === 'pen' || activeDraft.type === 'highlighter') {
        setActiveDraft((prev) => {
          if (!prev || (prev.type !== 'pen' && prev.type !== 'highlighter')) return prev;
          return {
            ...prev,
            points: [...prev.points, coords],
          };
        });
      } else if (activeDraft.type === 'arrow') {
        setActiveDraft((prev) => {
          if (!prev || prev.type !== 'arrow') return prev;
          return {
            ...prev,
            endX: coords.x,
            endY: coords.y,
          };
        });
      } else if (activeDraft.type === 'rectangle') {
        setActiveDraft((prev) => {
          if (!prev || prev.type !== 'rectangle') return prev;
          const originX = prev.startX ?? prev.x;
          const originY = prev.startY ?? prev.y;
          const minX = Math.min(originX, coords.x);
          const minY = Math.min(originY, coords.y);
          const width = Math.abs(coords.x - originX);
          const height = Math.abs(coords.y - originY);
          return {
            ...prev,
            startX: originX,
            startY: originY,
            x: minX,
            y: minY,
            width,
            height,
          };
        });
      }
    },
    [activeDraft, activeTool, getNaturalCoords]
  );

  // Pointer Up on SVG
  const handlePointerUp = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}

      // Commit SELECT drag
      if (activeTool === 'select' && selectDragRef.current) {
        const orig = selectDragRef.current.origElement;
        const current = elementsRef.current.find((el) => el.id === orig.id);
        const hasMoved = current && JSON.stringify(current) !== JSON.stringify(orig);
        if (hasMoved) {
          const previousElements = elementsRef.current.map((el) => (el.id === orig.id ? orig : el));
          undoStackRef.current.push(previousElements);
          redoStackRef.current = [];
          scheduleSave();
        }
        selectDragRef.current = null;
        return;
      }

      if (!activeDraft) return;

      let shouldCommit = false;
      if (activeDraft.type === 'pen' || activeDraft.type === 'highlighter') {
        shouldCommit = activeDraft.points.length > 1;
      } else if (activeDraft.type === 'arrow') {
        const dx = activeDraft.endX - activeDraft.startX;
        const dy = activeDraft.endY - activeDraft.startY;
        shouldCommit = Math.sqrt(dx * dx + dy * dy) > 5;
      } else if (activeDraft.type === 'rectangle') {
        shouldCommit = activeDraft.width > 5 || activeDraft.height > 5;
      }

      if (shouldCommit) {
        commitElements([...elementsRef.current, activeDraft]);
      }

      setActiveDraft(null);
    },
    [activeDraft, activeTool, commitElements, scheduleSave]
  );

  // Commit Text Draft
  const commitTextDraft = useCallback(
    (text: string) => {
      if (!activeTextDraft) return;
      const trimmed = text.trim();
      if (trimmed) {
        const textElement: TextElement = {
          id: activeTextDraft.id,
          type: 'text',
          color,
          strokeWidth,
          x: activeTextDraft.x,
          y: activeTextDraft.y,
          text: trimmed,
          fontSize: activeTextDraft.fontSize,
        };
        commitElements([...elementsRef.current, textElement]);
      }
      setActiveTextDraft(null);
    },
    [activeTextDraft, color, strokeWidth, commitElements]
  );

  const cancelTextDraft = useCallback(() => {
    setActiveTextDraft(null);
  }, []);

  return {
    isDrawMode,
    setIsDrawMode,
    activeTool,
    setActiveTool,
    color,
    setColor,
    strokeWidth,
    setStrokeWidth,
    elements,
    selectedElementId,
    setSelectedElementId,
    activeDraft,
    activeTextDraft,
    isSpacePressed,
    saveStatus,
    save,
    undo,
    redo,
    clearAll,
    flushSave,
    commitTextDraft,
    cancelTextDraft,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    hasMarkings: elements.length > 0,
  };
}

/**
 * Geometric hit testing for element selection
 */
function hitTestElement(el: AnnotationElement, p: Point): boolean {
  const tolerance = Math.max(14, (el.strokeWidth || 4) * 2.5);

  if (el.type === 'pen' || el.type === 'highlighter') {
    return el.points.some((pt) => Math.hypot(pt.x - p.x, pt.y - p.y) <= tolerance);
  }

  if (el.type === 'rectangle') {
    const minX = Math.min(el.x, el.x + el.width);
    const maxX = Math.max(el.x, el.x + el.width);
    const minY = Math.min(el.y, el.y + el.height);
    const maxY = Math.max(el.y, el.y + el.height);
    return (
      p.x >= minX - tolerance &&
      p.x <= maxX + tolerance &&
      p.y >= minY - tolerance &&
      p.y <= maxY + tolerance
    );
  }

  if (el.type === 'arrow') {
    return distanceToSegment(p, { x: el.startX, y: el.startY }, { x: el.endX, y: el.endY }) <= tolerance;
  }

  if (el.type === 'text') {
    const width = Math.max(40, el.text.length * el.fontSize * 0.7);
    const height = el.fontSize * 1.5;
    return (
      p.x >= el.x - tolerance &&
      p.x <= el.x + width + tolerance &&
      p.y >= el.y - tolerance &&
      p.y <= el.y + height + tolerance
    );
  }

  return false;
}

function distanceToSegment(p: Point, v: Point, w: Point): number {
  const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
  if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
}

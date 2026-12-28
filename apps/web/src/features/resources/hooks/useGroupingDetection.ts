import { useState, useRef, useEffect, useCallback } from 'react';
import type { DragStartEvent, DragMoveEvent } from '@dnd-kit/core';

export interface UseGroupingDetectionOptions {
  dwellMs?: number;
  isGroupableTarget?: (activeId: string, overId: string) => boolean;
}

export function useGroupingDetection(options: UseGroupingDetectionOptions = {}) {
  const { dwellMs = 200, isGroupableTarget } = options;

  const [groupingTargetId, setGroupingTargetId] = useState<string | null>(null);
  const [isDisplacementFrozen, setIsDisplacementFrozen] = useState<boolean>(false);

  const groupingTargetIdRef = useRef<string | null>(null);
  const isDisplacementFrozenRef = useRef<boolean>(false);
  const latchedTargetIdRef = useRef<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const dwellTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentHoverCandidateRef = useRef<string | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  // Capture-phase pointer listener to track real-time cursor coordinates anywhere on screen,
  // completely bypassing any pointer-capture restrictions from dnd-kit or child elements.
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
    };

    window.addEventListener('pointermove', handlePointerMove, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove, { capture: true });
    };
  }, []);

  const clearTimer = useCallback(() => {
    if (dwellTimerRef.current) {
      clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
  }, []);

  const resetGrouping = useCallback(() => {
    clearTimer();
    currentHoverCandidateRef.current = null;
    latchedTargetIdRef.current = null;
    groupingTargetIdRef.current = null;
    isDisplacementFrozenRef.current = false;
    setGroupingTargetId(null);
    setIsDisplacementFrozen(false);
  }, [clearTimer]);

  const onDragStart = useCallback((event: DragStartEvent) => {
    activeIdRef.current = String(event.active.id);
    resetGrouping();
  }, [resetGrouping]);

  const onDragMove = useCallback((event: DragMoveEvent) => {
    const { active, over } = event;
    const activeId = String(active.id);

    if (!over || over.id === active.id) {
      // If we are currently sticky latched, check if pointer is still hovering inside the latched card's rect
      if (latchedTargetIdRef.current && pointerRef.current) {
        // If over became null because of displacement or cursor movement, reset
        resetGrouping();
        return;
      }
      resetGrouping();
      return;
    }

    const overId = String(over.id);

    // If a validator is provided, ensure active and over can be grouped together
    if (isGroupableTarget && !isGroupableTarget(activeId, overId)) {
      resetGrouping();
      return;
    }

    const overRect = over.rect;
    const pointer = pointerRef.current;

    // 1. Sticky Latch Check: if already latched to this card, keep it locked as long as pointer
    // is inside the card's outer boundaries (resistance to micro-wobble)
    if (latchedTargetIdRef.current === overId && pointer && overRect) {
      const isWithinOuterBounds =
        pointer.x >= overRect.left &&
        pointer.x <= overRect.right &&
        pointer.y >= overRect.top &&
        pointer.y <= overRect.bottom;

      if (isWithinOuterBounds) {
        // Stay locked!
        if (!isDisplacementFrozenRef.current) {
          isDisplacementFrozenRef.current = true;
          setIsDisplacementFrozen(true);
        }
        return;
      } else {
        // Pointer left the card boundary entirely
        resetGrouping();
        return;
      }
    }

    // 2. Spatial 70/15/15 Rule:
    // Check whether the pointer is within the central 70% bounding box of the target card
    // (relY: 0.15 to 0.85, relX: 0.10 to 0.90)
    let isInsideCenter = false;
    if (pointer && overRect) {
      const relY = (pointer.y - overRect.top) / overRect.height;
      const relX = (pointer.x - overRect.left) / overRect.width;

      isInsideCenter = relY >= 0.15 && relY <= 0.85 && relX >= 0.10 && relX <= 0.90;
    }

    if (!isInsideCenter) {
      // Pointer is in the outer 15% edge (reordering zone)
      resetGrouping();
      return;
    }

    // 3. Frame 0 Displacement Freeze:
    // The moment the cursor is inside the 70% center body, freeze displacement immediately
    // so the target card NEVER jumps or slides away while the user hovers over it.
    if (!isDisplacementFrozenRef.current) {
      isDisplacementFrozenRef.current = true;
      setIsDisplacementFrozen(true);
    }

    // If we're already counting dwell for this candidate, let timer complete
    if (currentHoverCandidateRef.current === overId) {
      return;
    }

    // New candidate entered: start 200ms dwell friction timer
    clearTimer();
    currentHoverCandidateRef.current = overId;
    dwellTimerRef.current = setTimeout(() => {
      latchedTargetIdRef.current = overId;
      groupingTargetIdRef.current = overId;
      setGroupingTargetId(overId);
    }, dwellMs);
  }, [clearTimer, dwellMs, isGroupableTarget, resetGrouping]);

  const onDragEnd = useCallback(() => {
    const targetId = latchedTargetIdRef.current || groupingTargetIdRef.current;
    clearTimer();
    activeIdRef.current = null;
    currentHoverCandidateRef.current = null;
    latchedTargetIdRef.current = null;
    groupingTargetIdRef.current = null;
    isDisplacementFrozenRef.current = false;
    setGroupingTargetId(null);
    setIsDisplacementFrozen(false);
    return targetId;
  }, [clearTimer]);

  const onDragCancel = useCallback(() => {
    activeIdRef.current = null;
    resetGrouping();
  }, [resetGrouping]);

  return {
    groupingTargetId,
    groupingTargetIdRef,
    isDisplacementFrozen,
    onDragStart,
    onDragMove,
    onDragEnd,
    onDragCancel,
    resetGrouping,
  };
}

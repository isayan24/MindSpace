import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useScratchpadDock } from '../store/scratchpadDockStore';
import { ExcalidrawWrapper } from './ExcalidrawWrapper';

interface ScratchpadSplitDockProps {
  workspaceId: string;
}

export function ScratchpadSplitDock({ workspaceId }: ScratchpadSplitDockProps) {
  const {
    isOpen,
    dockWidth,
    isExpanded,
    close,
    toggle,
    setWidth,
    toggleExpanded,
    resetToBalanced,
  } = useScratchpadDock();

  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isResizingRef = useRef(false);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
      resizeCleanupRef.current = null;
    };
  }, []);

  // Global keyboard shortcut: Ctrl+Shift+E / Cmd+Shift+E
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'E' || e.key === 'e')) {
        e.preventDefault();
        toggle();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toggle]);

  // Resizable drag handle logic
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    resizeCleanupRef.current?.();
    isResizingRef.current = true;
    setIsResizing(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      
      const parent = containerRef.current?.parentElement;
      const totalWidth = parent ? parent.clientWidth : window.innerWidth;
      const rightEdge = parent ? parent.getBoundingClientRect().right : window.innerWidth;
      
      const rawWidth = rightEdge - moveEvent.clientX;
      setWidth(rawWidth, totalWidth);
    };

    const cleanup = () => {
      isResizingRef.current = false;
      setIsResizing(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', cleanup);
      if (resizeCleanupRef.current === cleanup) {
        resizeCleanupRef.current = null;
      }
    };

    resizeCleanupRef.current = cleanup;
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', cleanup);
  }, [setWidth]);

  // Double-click divider to balance 50/50
  const handleDoubleClickDivider = useCallback(() => {
    const parent = containerRef.current?.parentElement;
    const totalWidth = parent ? parent.clientWidth : window.innerWidth;
    resetToBalanced(totalWidth);
  }, [resetToBalanced]);

  if (!isOpen || !workspaceId) return null;

  return (
    <>
      {/* Global Transparent Drag Shield: prevents webviews / iframes from stealing pointer events during drag */}
      {isResizing && (
        <div className="fixed inset-0 z-[9999] cursor-col-resize select-none bg-transparent" />
      )}

      <div
        ref={containerRef}
        className={
          isExpanded
            ? 'fixed inset-0 z-50 flex shadow-2xl bg-[var(--background)] transition-all duration-150 ease-out'
            : 'relative h-full flex shrink-0 transition-all duration-75 ease-out'
        }
        style={{
          width: isExpanded ? '100%' : `${dockWidth}px`,
        }}
      >
        {/* Draggable resize divider handle */}
        {!isExpanded && (
          <div
            onMouseDown={handleMouseDown}
            onDoubleClick={handleDoubleClickDivider}
            title="Drag to resize Whiteboard (Double-click for 50/50 split)"
            className={`group absolute -left-2.5 top-0 bottom-0 w-3.5 h-full cursor-col-resize z-20 flex items-center justify-center select-none ${
              isResizing ? 'cursor-col-resize' : ''
            }`}
          >
            {/* Visual divider line */}
            <div
              className={`w-0.5 h-full transition-colors ${
                isResizing
                  ? 'bg-[var(--primary)]'
                  : 'bg-transparent group-hover:bg-[var(--primary)]/70'
              }`}
            />

            {/* Centered grip pill */}
            <div
              className={`absolute top-1/2 -translate-y-1/2 w-4 h-9 rounded-full bg-[var(--surface)] border border-[var(--border)] shadow-md flex items-center justify-center transition-all ${
                isResizing
                  ? 'opacity-100 ring-2 ring-[var(--primary)]/40 scale-105'
                  : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <div className="flex flex-col gap-0.5 items-center">
                <div className="w-0.5 h-1 bg-[var(--text-muted)] rounded-full" />
                <div className="w-0.5 h-1 bg-[var(--text-muted)] rounded-full" />
                <div className="w-0.5 h-1 bg-[var(--text-muted)] rounded-full" />
              </div>
            </div>
          </div>
        )}

        {/* Main Dock Container */}
        <div
          className={`flex-1 min-w-0 overflow-hidden ${
            isExpanded ? 'h-full bg-[var(--surface)]' : 'ds-sheet ds-split-dock'
          }`}
        >
          <ExcalidrawWrapper
            key={workspaceId}
            workspaceId={workspaceId}
            isSplitView={true}
            onClose={close}
            isExpanded={isExpanded}
            onToggleExpand={toggleExpanded}
          />
        </div>
      </div>
    </>
  );
}

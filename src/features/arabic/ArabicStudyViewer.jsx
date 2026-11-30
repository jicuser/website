import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Hand, Minus, Plus, Scan } from 'lucide-react';
import {
  STUDY_VIEW_LIMITS,
  clampStudyView,
  fitStudyView,
  panStudyView,
  revealStudyRect,
  studyVisibleArea,
  zoomStudyView,
} from './arabicViewportModel.mjs';
import './arabic-study-viewer.css';

const sameView = (a, b) => a.scale === b.scale && a.x === b.x && a.y === b.y;
const point = (event) => ({ x: event.clientX, y: event.clientY });
const centre = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * A local 2D study camera. The source text and child interactions stay owned by
 * the lesson. A stable contextKey resets the camera when the word/sentence changes.
 * controls and inspector are unscaled; the inspector never adds page height.
 * A descendant with data-study-anchor is revealed when the inspector is used,
 * so changes keep their original Arabic visible rather than a previous tree node.
 */
export default function ArabicStudyViewer({
  children,
  title = 'Explore the Arabic',
  contextKey,
  inspector = null,
  controls = null,
  className = '',
}) {
  const id = useId();
  const viewportRef = useRef(null);
  const surfaceRef = useRef(null);
  const worldRef = useRef(null);
  const inspectorRef = useRef(null);
  const geometryRef = useRef({ width: 1, height: 1, contentWidth: 1, contentHeight: 1 });
  const viewRef = useRef({ scale: 1, x: 0, y: 0 });
  const fitMode = useRef(true);
  const fitRequested = useRef(true);
  const inspected = useRef(false);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const focusTarget = useRef(null);
  const revealFrame = useRef(0);
  const measureRef = useRef(null);
  const [view, setView] = useState(viewRef.current);
  const [panMode, setPanMode] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(0);
  const hasInspector = Boolean(inspector);

  const commit = useCallback((next) => {
    viewRef.current = next;
    setView((old) => (sameView(old, next) ? old : next));
  }, []);

  const revealFocus = useCallback(() => {
    cancelAnimationFrame(revealFrame.current);
    revealFrame.current = requestAnimationFrame(() => {
      const target = focusTarget.current;
      const viewport = viewportRef.current;
      const surface = surfaceRef.current;
      if (!viewport || !surface || !target?.isConnected || !worldRef.current?.contains(target))
        return;
      // Native focus scrolling must not introduce a second, invisible camera.
      surface.scrollLeft = 0;
      surface.scrollTop = 0;
      const origin = viewport.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      commit(
        revealStudyRect(
          viewRef.current,
          {
            left: rect.left - origin.left,
            right: rect.right - origin.left,
            top: rect.top - origin.top,
            bottom: rect.bottom - origin.top,
          },
          geometryRef.current,
        ),
      );
    });
  }, [commit]);

  const clearRevealTarget = useCallback(() => {
    focusTarget.current = null;
    cancelAnimationFrame(revealFrame.current);
  }, []);

  const cancelGesture = useCallback(() => {
    const captured = [...pointers.current];
    pointers.current.clear();
    gesture.current = null;
    for (const [pointerId, entry] of captured) {
      try {
        if (entry.target?.hasPointerCapture?.(pointerId))
          entry.target.releasePointerCapture(pointerId);
      } catch {
        // A selected word can be replaced while its pointer is being released.
      }
    }
    setDragging(false);
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    const world = worldRef.current;
    if (!viewport || !world) return undefined;
    let frame = 0;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      if (!width || !height || !world.offsetWidth || !world.offsetHeight) return;
      const origin = viewport.getBoundingClientRect();
      const detail = inspectorRef.current?.getBoundingClientRect();
      const next = {
        width,
        height,
        contentWidth: world.offsetWidth,
        contentHeight: world.offsetHeight,
        visible: studyVisibleArea(
          width,
          height,
          detail
            ? { left: detail.left - origin.left, top: detail.top - origin.top, width: detail.width }
            : null,
        ),
      };
      const previous = geometryRef.current;
      const inspectorChanged = inspected.current !== hasInspector;
      const viewportChanged = previous.width !== width || previous.height !== height;
      const worldChanged =
        previous.contentWidth !== next.contentWidth ||
        previous.contentHeight !== next.contentHeight;
      const shouldFit =
        fitMode.current &&
        (fitRequested.current ||
          viewportChanged ||
          (worldChanged && !hasInspector && !inspectorChanged));
      inspected.current = hasInspector;
      fitRequested.current = false;
      geometryRef.current = next;
      setViewportWidth((old) => (old === width ? old : width));
      // A detail card may move the camera to keep the selection visible, never shrink its text.
      commit(shouldFit ? fitStudyView(next) : clampStudyView(viewRef.current, next));
      if (focusTarget.current) revealFocus();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measureRef.current = measure;
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(viewport);
    observer?.observe(world);
    if (inspectorRef.current) observer?.observe(inspectorRef.current);
    window.addEventListener('resize', schedule, { passive: true });
    document.fonts?.addEventListener?.('loadingdone', schedule);
    document.fonts?.ready?.then(() => {
      if (!disposed) schedule();
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(revealFrame.current);
      window.removeEventListener('resize', schedule);
      document.fonts?.removeEventListener?.('loadingdone', schedule);
      if (measureRef.current === measure) measureRef.current = null;
    };
  }, [commit, hasInspector, revealFocus]);

  useEffect(() => {
    fitMode.current = true;
    fitRequested.current = true;
    clearRevealTarget();
    suppressClick.current = false;
    cancelGesture();
    setPanMode(false);
    measureRef.current?.();
  }, [contextKey, cancelGesture, clearRevealTarget]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return undefined;
    const wheel = (event) => {
      // Ordinary scrolling remains the page's. Modified scrolling deliberately zooms this view.
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      clearRevealTarget();
      fitMode.current = false;
      const rect = surface.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const delta = Math.max(-360, Math.min(360, event.deltaY * unit));
      commit(
        zoomStudyView(
          viewRef.current,
          viewRef.current.scale * Math.exp(-delta * 0.002),
          geometryRef.current,
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
        ),
      );
    };
    surface.addEventListener('wheel', wheel, { passive: false });
    return () => surface.removeEventListener('wheel', wheel);
  }, [commit, clearRevealTarget]);

  function fit() {
    cancelGesture();
    clearRevealTarget();
    fitMode.current = true;
    commit(fitStudyView(geometryRef.current));
  }
  function zoom(factor) {
    clearRevealTarget();
    fitMode.current = false;
    commit(zoomStudyView(viewRef.current, viewRef.current.scale * factor, geometryRef.current));
  }
  function reset() {
    cancelGesture();
    clearRevealTarget();
    fitMode.current = false;
    commit(clampStudyView({ ...fitStudyView(geometryRef.current), scale: 1 }, geometryRef.current));
  }
  function localPoint(value) {
    const rect = viewportRef.current.getBoundingClientRect();
    return { x: value.x - rect.left, y: value.y - rect.top };
  }
  function start(event) {
    if (!pointers.current.size) suppressClick.current = false;
    if (!panMode || (event.pointerType !== 'touch' && event.button !== 0)) return;
    if (
      event.target.closest?.(
        'input, textarea, select, [contenteditable="true"], [data-viewer-no-pan]',
      )
    )
      return;
    if (pointers.current.size >= 2) return;
    clearRevealTarget();
    const target = event.target;
    pointers.current.set(event.pointerId, { ...point(event), target });
    // Capturing the original descendant preserves an ordinary tap's click target.
    target.setPointerCapture?.(event.pointerId);
    const entries = [...pointers.current.values()];
    gesture.current =
      entries.length === 2
        ? {
            kind: 'pinch',
            origin: centre(...entries),
            distance: distance(...entries),
            view: viewRef.current,
          }
        : { kind: 'pan', origin: point(event), view: viewRef.current };
  }
  function move(event) {
    const entry = pointers.current.get(event.pointerId);
    if (!entry || !gesture.current) return;
    pointers.current.set(event.pointerId, { ...entry, ...point(event) });
    const current = gesture.current;
    const entries = [...pointers.current.values()];
    if (current.kind === 'pinch' && entries.length === 2) {
      const now = centre(...entries);
      const nextDistance = distance(...entries);
      if (current.distance < 1) return;
      const enlarged = zoomStudyView(
        current.view,
        (current.view.scale * nextDistance) / current.distance,
        geometryRef.current,
        localPoint(current.origin),
      );
      commit(
        panStudyView(
          enlarged,
          now.x - current.origin.x,
          now.y - current.origin.y,
          geometryRef.current,
        ),
      );
    } else {
      const dx = event.clientX - current.origin.x;
      const dy = event.clientY - current.origin.y;
      if (!suppressClick.current && Math.hypot(dx, dy) < STUDY_VIEW_LIMITS.dragThreshold) return;
      commit(panStudyView(current.view, dx, dy, geometryRef.current));
    }
    // Pointer focus may have followed pointerdown; a real drag owns the camera.
    clearRevealTarget();
    fitMode.current = false;
    suppressClick.current = true;
    setDragging(true);
    event.preventDefault();
    event.stopPropagation();
  }
  function end(event) {
    const entry = pointers.current.get(event.pointerId);
    if (!entry) return;
    pointers.current.delete(event.pointerId);
    if (entry.target?.hasPointerCapture?.(event.pointerId))
      entry.target.releasePointerCapture(event.pointerId);
    const remaining = [...pointers.current.values()][0];
    gesture.current = remaining ? { kind: 'pan', origin: remaining, view: viewRef.current } : null;
    if (!remaining) setDragging(false);
  }
  function click(event) {
    if (suppressClick.current && event.detail !== 0) {
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (worldRef.current?.contains(event.target))
      focusTarget.current =
        event.target.closest?.(
          '[data-study-target], .arabic-glyph-group, button, a, [role="button"]',
        ) || event.target;
  }
  function revealSource() {
    const anchor = worldRef.current?.querySelector('[data-study-anchor]');
    if (!anchor) return;
    // Inspector options update the lesson after this capture handler. The next
    // animation frame and any resulting resize both measure the updated source.
    focusTarget.current = anchor;
    revealFocus();
  }
  function keyboard(event) {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey)
      return;
    const amount = STUDY_VIEW_LIMITS.panStep * (event.shiftKey ? 3 : 1);
    const moves = {
      ArrowLeft: [-amount, 0],
      ArrowRight: [amount, 0],
      ArrowUp: [0, -amount],
      ArrowDown: [0, amount],
    };
    if (moves[event.key]) {
      clearRevealTarget();
      fitMode.current = false;
      commit(panStudyView(viewRef.current, ...moves[event.key], geometryRef.current));
    } else if (event.key === '+' || event.key === '=') zoom(STUDY_VIEW_LIMITS.zoomStep);
    else if (event.key === '-') zoom(1 / STUDY_VIEW_LIMITS.zoomStep);
    else if (event.key === '0' || event.key === 'Home') fit();
    else if (event.key === 'Escape' && panMode) {
      cancelGesture();
      setPanMode(false);
    } else return;
    event.preventDefault();
  }

  return (
    <section className={`arabic-study-viewer ${className}`.trim()} aria-labelledby={`${id}-title`}>
      <header className="arabic-study-heading" dir="ltr">
        <strong id={`${id}-title`}>{title}</strong>
        <span className="arabic-study-mode">{panMode ? 'Pan' : 'Explore'}</span>
      </header>
      {controls && (
        <div className="arabic-study-context-controls" dir="ltr">
          {controls}
        </div>
      )}
      <div
        ref={viewportRef}
        className="arabic-study-viewport"
        data-inspector-position={viewportWidth >= 600 ? 'side' : 'bottom'}
        data-study-scale={view.scale}
      >
        <div
          ref={surfaceRef}
          className="arabic-study-surface"
          data-pan={panMode}
          data-dragging={dragging}
          tabIndex={0}
          role="group"
          aria-label={`${title} canvas`}
          aria-describedby={`${id}-help`}
          onPointerDownCapture={start}
          onPointerMoveCapture={move}
          onPointerUpCapture={end}
          onPointerCancelCapture={end}
          onLostPointerCapture={end}
          onClickCapture={click}
          onKeyDown={keyboard}
          onFocusCapture={(event) => {
            if (!worldRef.current?.contains(event.target)) return;
            focusTarget.current = event.target;
            revealFocus();
          }}
        >
          <div
            ref={worldRef}
            className="arabic-study-world"
            style={{
              transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            }}
          >
            {children}
          </div>
        </div>
        {hasInspector && (
          <div
            ref={inspectorRef}
            className="arabic-study-inspector"
            onFocusCapture={revealSource}
            onClickCapture={revealSource}
          >
            {inspector}
          </div>
        )}
      </div>
      <div className="arabic-study-toolbar" role="group" aria-label="Study view controls" dir="ltr">
        <div className="arabic-study-zoom">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => zoom(1 / STUDY_VIEW_LIMITS.zoomStep)}
            disabled={view.scale <= STUDY_VIEW_LIMITS.minScale}
          >
            <Minus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="arabic-study-percentage"
            aria-label="Reset view to 100%"
            title="Reset view to 100%"
            onClick={reset}
          >
            {Math.round(view.scale * 100)}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => zoom(STUDY_VIEW_LIMITS.zoomStep)}
            disabled={view.scale >= STUDY_VIEW_LIMITS.maxScale}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
        <button type="button" aria-label="Fit view" onClick={fit}>
          <Scan size={17} aria-hidden="true" /> Fit
        </button>
        <button
          type="button"
          aria-label="Pan view"
          aria-pressed={panMode}
          onClick={() => {
            cancelGesture();
            clearRevealTarget();
            setPanMode((value) => !value);
          }}
        >
          <Hand size={17} aria-hidden="true" /> Pan
        </button>
      </div>
      <p className="arabic-study-help" id={`${id}-help`}>
        {panMode
          ? 'Drag to move · pinch to zoom · switch Pan off to scroll.'
          : 'Tap to explore · zoom for detail · Pan to move.'}
        <span className="sr-only">
          {' '}
          Focus the canvas to use arrow keys, plus or minus. Home fits the view. Escape leaves Pan
          mode.
        </span>
      </p>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {Math.round(view.scale * 100)}% zoom. {panMode ? 'Pan enabled.' : 'Explore mode.'}
      </span>
    </section>
  );
}

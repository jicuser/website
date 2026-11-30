export const STUDY_VIEW_LIMITS = Object.freeze({
  minScale: 0.1,
  maxScale: 4,
  zoomStep: 1.25,
  panStep: 32,
  padding: 16,
  dragThreshold: 6,
});

const finite = (value, fallback = 0) => (Number.isFinite(value) ? value : fallback);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const positive = (value) => Math.max(1, finite(value, 1));

/** The visible study area excludes the unscaled inspector, when one is open. */
export function studyVisibleArea(width, height, inspector = null) {
  const w = positive(width);
  const h = positive(height);
  const padding = Math.min(STUDY_VIEW_LIMITS.padding, w / 4, h / 4);
  const area = { left: padding, top: padding, right: w - padding, bottom: h - padding };
  if (inspector && Number.isFinite(inspector.left) && Number.isFinite(inspector.top)) {
    if (finite(inspector.width) >= w * 0.6) {
      area.bottom = clamp(inspector.top - 10, area.top + 1, area.bottom);
    } else {
      area.right = clamp(inspector.left - 10, area.left + 1, area.right);
    }
  }
  return area;
}

export function normaliseStudyGeometry(raw = {}) {
  const width = positive(raw.width);
  const height = positive(raw.height);
  const fallback = studyVisibleArea(width, height);
  const left = clamp(finite(raw.visible?.left, fallback.left), 0, width - 1);
  const top = clamp(finite(raw.visible?.top, fallback.top), 0, height - 1);
  return {
    width,
    height,
    contentWidth: positive(raw.contentWidth),
    contentHeight: positive(raw.contentHeight),
    visible: {
      left,
      top,
      right: clamp(finite(raw.visible?.right, fallback.right), left + 1, width),
      bottom: clamp(finite(raw.visible?.bottom, fallback.bottom), top + 1, height),
    },
  };
}

/** Coordinates are CSS pixels from the centre of the complete viewport. */
export function studyViewBounds(rawGeometry, scale = 1) {
  const geometry = normaliseStudyGeometry(rawGeometry);
  const zoom = clamp(finite(scale, 1), STUDY_VIEW_LIMITS.minScale, STUDY_VIEW_LIMITS.maxScale);
  const axis = (viewport, content, start, end) => {
    const centre = (start + end - viewport) / 2;
    const travel = Math.max(0, (content * zoom - (end - start)) / 2);
    return { min: centre - travel, max: centre + travel };
  };
  const x = axis(
    geometry.width,
    geometry.contentWidth,
    geometry.visible.left,
    geometry.visible.right,
  );
  const y = axis(
    geometry.height,
    geometry.contentHeight,
    geometry.visible.top,
    geometry.visible.bottom,
  );
  return { minX: x.min, maxX: x.max, minY: y.min, maxY: y.max };
}

export function clampStudyView(view = {}, geometry) {
  const scale = clamp(
    finite(view.scale, 1),
    STUDY_VIEW_LIMITS.minScale,
    STUDY_VIEW_LIMITS.maxScale,
  );
  const bounds = studyViewBounds(geometry, scale);
  return {
    scale,
    x: clamp(finite(view.x), bounds.minX, bounds.maxX),
    y: clamp(finite(view.y), bounds.minY, bounds.maxY),
  };
}

export function fitStudyView(rawGeometry) {
  const geometry = normaliseStudyGeometry(rawGeometry);
  const { left, right, top, bottom } = geometry.visible;
  return clampStudyView(
    {
      scale: Math.min(
        1,
        (right - left) / geometry.contentWidth,
        (bottom - top) / geometry.contentHeight,
      ),
      x: (left + right - geometry.width) / 2,
      y: (top + bottom - geometry.height) / 2,
    },
    geometry,
  );
}

export function panStudyView(view, dx, dy, geometry) {
  const current = clampStudyView(view, geometry);
  return clampStudyView(
    { ...current, x: current.x + finite(dx), y: current.y + finite(dy) },
    geometry,
  );
}

/** Keep the content beneath the pointer stationary until a safe edge is reached. */
export function zoomStudyView(view, nextScale, rawGeometry, anchor = null) {
  const geometry = normaliseStudyGeometry(rawGeometry);
  const current = clampStudyView(view, geometry);
  const scale = clamp(
    finite(nextScale, current.scale),
    STUDY_VIEW_LIMITS.minScale,
    STUDY_VIEW_LIMITS.maxScale,
  );
  const x =
    finite(anchor?.x, (geometry.visible.left + geometry.visible.right) / 2) - geometry.width / 2;
  const y =
    finite(anchor?.y, (geometry.visible.top + geometry.visible.bottom) / 2) - geometry.height / 2;
  const ratio = scale / current.scale;
  return clampStudyView(
    { scale, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio },
    geometry,
  );
}

/** Reveal a focused descendant without changing its zoom or moving it behind the inspector. */
export function revealStudyRect(view, rect, rawGeometry) {
  const geometry = normaliseStudyGeometry(rawGeometry);
  if (!rect || !['left', 'right', 'top', 'bottom'].every((key) => Number.isFinite(rect[key])))
    return clampStudyView(view, geometry);
  const move = (start, end, minimum, maximum) => {
    if (end - start > maximum - minimum) return (minimum + maximum - start - end) / 2;
    if (start < minimum) return minimum - start;
    if (end > maximum) return maximum - end;
    return 0;
  };
  return panStudyView(
    view,
    move(rect.left, rect.right, geometry.visible.left, geometry.visible.right),
    move(rect.top, rect.bottom, geometry.visible.top, geometry.visible.bottom),
    geometry,
  );
}

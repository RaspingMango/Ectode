export interface HorizontalWheelInput {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  deltaX: number;
  deltaY: number;
  deltaMode?: number;
}

export interface HorizontalWheelResult {
  consume: boolean;
  nextScrollLeft: number;
}

export function normalizeWheelDeltaPx(
  delta: number,
  deltaMode: number = 0,
  containerWidth: number = 400
): number {
  if (!Number.isFinite(delta) || delta === 0) return 0;
  if (deltaMode === 1) {
    return delta * 16;
  }
  if (deltaMode === 2) {
    return delta * Math.max(containerWidth * 0.85, 100);
  }
  return delta;
}

export function computeHorizontalWheelScroll(
  input: HorizontalWheelInput
): HorizontalWheelResult {
  const { scrollLeft, scrollWidth, clientWidth, deltaX, deltaY, deltaMode = 0 } = input;
  const maxScroll = scrollWidth - clientWidth;

  if (maxScroll <= 1) {
    return { consume: false, nextScrollLeft: scrollLeft };
  }

  const normX = normalizeWheelDeltaPx(deltaX, deltaMode, clientWidth);
  const normY = normalizeWheelDeltaPx(deltaY, deltaMode, clientWidth);

  if (Math.abs(normX) > Math.abs(normY) || normY === 0) {
    return { consume: false, nextScrollLeft: scrollLeft };
  }

  const clampedCurrent = Math.max(0, Math.min(maxScroll, scrollLeft));
  const nextScrollLeft = Math.max(0, Math.min(maxScroll, clampedCurrent + normY));

  if (Math.abs(nextScrollLeft - clampedCurrent) < 0.5) {
    return { consume: false, nextScrollLeft: clampedCurrent };
  }

  return { consume: true, nextScrollLeft };
}

export interface DragScrollStepResult {
  moved: boolean;
  nextScrollLeft: number;
}

export function computeDragScrollStep(
  startScrollLeft: number,
  startClientX: number,
  currentClientX: number,
  dragThresholdPx: number = 5
): DragScrollStepResult {
  const deltaX = currentClientX - startClientX;
  return {
    moved: Math.abs(deltaX) > dragThresholdPx,
    nextScrollLeft: Math.max(0, startScrollLeft - deltaX),
  };
}
